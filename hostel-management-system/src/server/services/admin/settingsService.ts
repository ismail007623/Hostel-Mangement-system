// Admin settings service (Phase 10).
// Ported 1:1 from app/services/admin/settings_service.py.
//
// One section at a time: each update is partial (only the fields sent
// change), validated by the section schema, and written to the audit
// log field by field so an old value is never lost silently. Changing
// rent defaults, grace days, security or notice rules never rewrites
// historical rent cycles or payments — those rows carry their own
// frozen snapshots.
//
// Rent duration is fixed at 30 days (locked POC rule): the API refuses
// any other value instead of silently ignoring it.

import type { Hostel, HostelPaymentAccount, User } from "@prisma/client";
import { z } from "zod";
import { emailSchema } from "@/lib/email";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";
import { verifyPassword } from "@/server/auth";
import { isoDateTime } from "@/server/services/resident/rentService";

export const PAYMENT_METHODS = ["Cash", "Bank", "Easypaisa", "JazzCash"] as const;
export const RENT_DURATION_DAYS = 30;

export interface GeneralSettingsUpdate {
  name?: string | null;
  description?: string | null;
  address?: string | null;
  contact_phone?: string | null;
  whatsapp_number?: string | null;
  email?: string | null;
  logo_url?: string | null;
  facilities?: string[] | null;
  image_urls?: string[] | null;
}

export interface RentSettingsUpdate {
  default_monthly_rent?: number | null;
  grace_days?: number | null;
  default_ac_amount?: number | null;
  default_cooler_amount?: number | null;
  default_geyser_amount?: number | null;
}

export interface SecuritySettingsUpdate {
  security_standard?: number | null;
  notice_period_days?: number | null;
  checkout_rules?: string | null;
  refund_policy?: string | null;
  deduction_policy?: string | null;
  final_month_policy?: string | null;
}

export interface PoliciesUpdate {
  rules_text?: string | null;
  admission_requirements?: string | null;
  payment_policy?: string | null;
  notice_policy?: string | null;
  security_terms?: string | null;
  hostel_timings?: string | null;
}

export interface PaymentAccountUpdate {
  method: string;
  account_title?: string | null;
  provider_name?: string | null;
  account_number?: string | null;
  wallet_number?: string | null;
  instructions?: string | null;
  is_active?: boolean | null;
}

export interface PaymentAccountsUpdate {
  accounts: PaymentAccountUpdate[];
}

export interface AccountUpdate {
  full_name?: string | null;
  phone?: string | null;
  email?: string | null;
  current_password?: string | null;
}

/** snake_case API field -> Prisma camelCase field, for hostel rows. */
const HOSTEL_FIELDS: Record<string, keyof Hostel> = {
  name: "name",
  description: "description",
  address: "address",
  contact_phone: "contactPhone",
  whatsapp_number: "whatsappNumber",
  email: "email",
  logo_url: "logoUrl",
  facilities: "facilities",
  image_urls: "imageUrls",
  grace_days: "graceDays",
  security_standard: "securityStandard",
  default_monthly_rent: "defaultMonthlyRent",
  notice_period_days: "noticePeriodDays",
  default_ac_amount: "defaultAcAmount",
  default_cooler_amount: "defaultCoolerAmount",
  default_geyser_amount: "defaultGeyserAmount",
  rules_text: "rulesText",
  admission_requirements: "admissionRequirements",
  payment_policy: "paymentPolicy",
  notice_policy: "noticePolicy",
  security_terms: "securityTerms",
  hostel_timings: "hostelTimings",
  checkout_rules: "checkoutRules",
  refund_policy: "refundPolicy",
  deduction_policy: "deductionPolicy",
  final_month_policy: "finalMonthPolicy",
};

const ACCOUNT_FIELDS: Record<string, keyof HostelPaymentAccount> = {
  account_title: "accountTitle",
  provider_name: "providerName",
  account_number: "accountNumber",
  wallet_number: "walletNumber",
  instructions: "instructions",
  is_active: "isActive",
};

async function hostelOrThrow(hostelId: number): Promise<Hostel> {
  const hostel = await prisma.hostel.findUnique({ where: { id: hostelId } });
  if (!hostel) throw new ApiError(404, "Hostel not found");
  return hostel;
}

/** Audit-friendly text for a stored value. */
function display(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map(String).join(", ");
  return String(value);
}

type AuditRow = {
  hostelId: number;
  adminId: number;
  section: string;
  field: string;
  oldValue: string | null;
  newValue: string | null;
};

/** Record one changed field (skipped when nothing changed). */
function auditRow(
  hostelId: number,
  adminId: number,
  section: string,
  field: string,
  oldValue: unknown,
  newValue: unknown,
): AuditRow | null {
  if (display(oldValue) === display(newValue)) return null;
  return {
    hostelId,
    adminId,
    section,
    field,
    oldValue: display(oldValue),
    newValue: display(newValue),
  };
}

/** Facilities as a list (stored as a JSON array). */
export function facilitiesList(hostel: Hostel): string[] {
  return jsonStringList(hostel.facilities);
}

/** Photo links as a list (stored as a JSON array). */
export function imageUrlList(hostel: Hostel): string[] {
  return jsonStringList(hostel.imageUrls);
}

function jsonStringList(raw: string | null): string[] {
  try {
    const data: unknown = JSON.parse(raw || "[]");
    if (!Array.isArray(data)) return [];
    return data.map(String).filter((item) => item.trim());
  } catch {
    return [];
  }
}

/** model_dump(exclude_none=True): only sent, non-null fields. */
function sentValues(payload: Record<string, unknown>): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(payload)) {
    if (value !== undefined && value !== null) values[field] = value;
  }
  return values;
}

function accountDict(account: HostelPaymentAccount | null, method: string) {
  return {
    method,
    account_title: account ? account.accountTitle : null,
    provider_name: account ? account.providerName : null,
    account_number: account ? account.accountNumber : null,
    wallet_number: account ? account.walletNumber : null,
    instructions: account ? account.instructions : null,
    // No row yet = not set up: only Cash starts active, the rest
    // need their details first.
    is_active: account ? account.isActive : method === "Cash",
  };
}

async function accountsByMethod(
  hostelId: number,
): Promise<Map<string, HostelPaymentAccount>> {
  const rows = await prisma.hostelPaymentAccount.findMany({ where: { hostelId } });
  return new Map(rows.map((row) => [row.method, row]));
}

/** The whole settings page in one payload. */
export async function getSettings(hostelId: number, admin: User) {
  const hostel = await hostelOrThrow(hostelId);
  const accounts = await accountsByMethod(hostelId);
  return {
    hostel_id: hostel.id,
    name: hostel.name,
    slug: hostel.slug,
    description: hostel.description,
    address: hostel.address,
    contact_phone: hostel.contactPhone,
    whatsapp_number: hostel.whatsappNumber,
    email: hostel.email,
    logo_url: hostel.logoUrl,
    facilities: facilitiesList(hostel),
    image_urls: imageUrlList(hostel),
    rent_duration_days: hostel.rentDurationDays,
    grace_days: hostel.graceDays,
    security_standard: hostel.securityStandard,
    default_monthly_rent: hostel.defaultMonthlyRent,
    notice_period_days: hostel.noticePeriodDays,
    default_ac_amount: hostel.defaultAcAmount,
    default_cooler_amount: hostel.defaultCoolerAmount,
    default_geyser_amount: hostel.defaultGeyserAmount,
    rules_text: hostel.rulesText,
    admission_requirements: hostel.admissionRequirements,
    payment_policy: hostel.paymentPolicy,
    notice_policy: hostel.noticePolicy,
    security_terms: hostel.securityTerms,
    hostel_timings: hostel.hostelTimings,
    checkout_rules: hostel.checkoutRules,
    refund_policy: hostel.refundPolicy,
    deduction_policy: hostel.deductionPolicy,
    final_month_policy: hostel.finalMonthPolicy,
    payment_accounts: PAYMENT_METHODS.map((m) => accountDict(accounts.get(m) ?? null, m)),
    account: { full_name: admin.fullName, phone: admin.phone, email: admin.email },
  };
}

/**
 * Set the given fields on the hostel row, auditing each change,
 * in one transaction; returns the full settings payload.
 */
async function applySection(
  hostel: Hostel,
  admin: User,
  section: string,
  values: Record<string, unknown>,
  preAudits: (AuditRow | null)[] = [],
  skipAudit: Set<string> = new Set(),
) {
  const audits: AuditRow[] = preAudits.filter((a): a is AuditRow => a !== null);
  const data: Record<string, unknown> = {};
  for (const [field, newValue] of Object.entries(values)) {
    const prismaField = HOSTEL_FIELDS[field];
    if (!prismaField) continue;
    const oldValue = hostel[prismaField];
    data[prismaField] = newValue;
    if (!skipAudit.has(field)) {
      const row = auditRow(hostel.id, admin.id, section, field, oldValue, newValue);
      if (row) audits.push(row);
    }
  }
  await prisma.$transaction(async (tx) => {
    if (Object.keys(data).length > 0) {
      await tx.hostel.update({ where: { id: hostel.id }, data });
    }
    if (audits.length > 0) {
      await tx.settingAuditLog.createMany({ data: audits });
    }
  });
  // Re-read the admin too, so the account block is never stale.
  const freshAdmin = (await prisma.user.findUnique({ where: { id: admin.id } })) ?? admin;
  return getSettings(hostel.id, freshAdmin);
}

/** Update public hostel information. */
export async function updateGeneral(
  hostelId: number,
  admin: User,
  payload: GeneralSettingsUpdate,
) {
  const hostel = await hostelOrThrow(hostelId);
  const values = sentValues(payload as Record<string, unknown>);
  // Audit the lists in readable form before they become JSON strings.
  const preAudits: (AuditRow | null)[] = [];
  for (const field of ["facilities", "image_urls"] as const) {
    if (field in values) {
      preAudits.push(
        auditRow(
          hostelId,
          admin.id,
          "general",
          field,
          field === "facilities" ? facilitiesList(hostel) : imageUrlList(hostel),
          values[field],
        ),
      );
    }
  }
  if ("facilities" in values) values.facilities = JSON.stringify(values.facilities);
  if ("image_urls" in values) values.image_urls = JSON.stringify(values.image_urls);
  return applySection(hostel, admin, "general", values, preAudits, new Set(["facilities", "image_urls"]));
}

/** Update rent defaults and grace days (future cycles only). */
export async function updateRent(hostelId: number, admin: User, payload: RentSettingsUpdate) {
  const hostel = await hostelOrThrow(hostelId);
  return applySection(hostel, admin, "rent", sentValues(payload as Record<string, unknown>));
}

/** Update security standard, notice period and checkout policies. */
export async function updateSecurity(
  hostelId: number,
  admin: User,
  payload: SecuritySettingsUpdate,
) {
  const hostel = await hostelOrThrow(hostelId);
  return applySection(hostel, admin, "security", sentValues(payload as Record<string, unknown>));
}

/** Update the hostel rules and policy texts. */
export async function updatePolicies(hostelId: number, admin: User, payload: PoliciesUpdate) {
  const hostel = await hostelOrThrow(hostelId);
  return applySection(hostel, admin, "policies", sentValues(payload as Record<string, unknown>));
}

/**
 * The old PUT /settings endpoint, now partial: only sent fields
 * change, and rent duration must stay 30 days.
 */
export async function updateLegacy(
  hostelId: number,
  admin: User,
  rentDurationDays: number | null,
  graceDays: number | null,
  securityStandard: number | null,
) {
  const hostel = await hostelOrThrow(hostelId);
  if (rentDurationDays !== null && rentDurationDays !== RENT_DURATION_DAYS) {
    throw new ApiError(400, "Rent duration is fixed at 30 days");
  }
  const values: Record<string, unknown> = {};
  if (graceDays !== null) values.grace_days = graceDays;
  if (securityStandard !== null) values.security_standard = securityStandard;
  return applySection(hostel, admin, "rent", values);
}

/**
 * Create or update the payment accounts, one row per method.
 * Disabling a method never touches historical payments.
 */
export async function updatePaymentAccounts(
  hostelId: number,
  admin: User,
  payload: PaymentAccountsUpdate,
) {
  await hostelOrThrow(hostelId);
  const accounts = await accountsByMethod(hostelId);
  // A method cannot be Active with empty required details: Bank
  // needs account title + number, wallets need title + wallet number.
  for (const item of payload.accounts) {
    const existing = accounts.get(item.method);
    const merged = {
      accountTitle: item.account_title ?? existing?.accountTitle ?? null,
      accountNumber: item.account_number ?? existing?.accountNumber ?? null,
      walletNumber: item.wallet_number ?? existing?.walletNumber ?? null,
      isActive: item.is_active ?? existing?.isActive ?? item.method === "Cash",
    };
    if (!merged.isActive) continue;
    if (item.method === "Bank" && !(merged.accountTitle ?? "").trim()) {
      throw new ApiError(400, "Bank cannot be active without an account title");
    }
    if (item.method === "Bank" && !(merged.accountNumber ?? "").trim()) {
      throw new ApiError(400, "Bank cannot be active without an account number / IBAN");
    }
    if ((item.method === "Easypaisa" || item.method === "JazzCash") && !(merged.accountTitle ?? "").trim()) {
      throw new ApiError(400, `${item.method} cannot be active without an account title`);
    }
    if ((item.method === "Easypaisa" || item.method === "JazzCash") && !(merged.walletNumber ?? "").trim()) {
      throw new ApiError(400, `${item.method} cannot be active without a mobile wallet number`);
    }
  }
  const audits: AuditRow[] = [];
  await prisma.$transaction(async (tx) => {
    for (const item of payload.accounts) {
      const values = sentValues(item as unknown as Record<string, unknown>);
      const method = values.method as string;
      delete values.method;
      let row = accounts.get(method) ?? null;
      if (!row) {
        row = await tx.hostelPaymentAccount.create({ data: { hostelId, method } });
      }
      const data: Record<string, unknown> = {};
      for (const [field, newValue] of Object.entries(values)) {
        const prismaField = ACCOUNT_FIELDS[field];
        if (!prismaField) continue;
        const oldValue = row[prismaField];
        data[prismaField] = newValue;
        const audit = auditRow(
          hostelId,
          admin.id,
          "payments",
          `${method}.${field}`,
          oldValue,
          newValue,
        );
        if (audit) audits.push(audit);
      }
      if (Object.keys(data).length > 0) {
        await tx.hostelPaymentAccount.update({ where: { id: row.id }, data });
      }
    }
    if (audits.length > 0) {
      await tx.settingAuditLog.createMany({ data: audits });
    }
  });
  const freshAdmin = (await prisma.user.findUnique({ where: { id: admin.id } })) ?? admin;
  return getSettings(hostelId, freshAdmin);
}

/**
 * Payment methods the resident portal shows. A method is shown only
 * when it is active and usable: Cash needs nothing, Bank needs an
 * account number, and the wallets need a wallet number.
 */
export async function listActivePaymentMethods(hostelId: number) {
  const accounts = await accountsByMethod(hostelId);
  const out = [];
  for (const method of PAYMENT_METHODS) {
    const row = accounts.get(method);
    if (!row || !row.isActive) continue;
    if (method === "Bank" && !(row.accountNumber ?? "").trim()) continue;
    if (
      (method === "Easypaisa" || method === "JazzCash") &&
      !(row.walletNumber ?? "").trim()
    ) {
      continue;
    }
    out.push(accountDict(row, method));
  }
  return out;
}

/**
 * Update the admin's own name and login phone. A phone change needs
 * the current password and must stay unique across all users.
 */
export async function updateAccount(user: User, payload: AccountUpdate) {
  const values = sentValues(payload as unknown as Record<string, unknown>);
  const data: { phone?: string; fullName?: string; email?: string | null } = {};
  if ("phone" in values && values.phone !== user.phone) {
    if (
      !payload.current_password ||
      !(await verifyPassword(payload.current_password, user.passwordHash))
    ) {
      throw new ApiError(400, "Current password is required to change the phone number");
    }
    const clash = await prisma.user.findFirst({
      where: { phone: values.phone as string, id: { not: user.id } },
    });
    if (clash) throw new ApiError(400, "Phone already registered");
    data.phone = values.phone as string;
  }
  if ("full_name" in values) data.fullName = values.full_name as string;
  if ("email" in values) {
    const email = (values.email as string | null) || null;
    if (email !== user.email) {
      if (email) {
        const clash = await prisma.user.findFirst({
          where: { email, id: { not: user.id } },
        });
        if (clash) throw new ApiError(400, "This email is already used by another account");
      }
      data.email = email;
    }
  }
  const updated =
    Object.keys(data).length > 0
      ? await prisma.user.update({ where: { id: user.id }, data })
      : user;
  return { full_name: updated.fullName, phone: updated.phone, email: updated.email };
}

/** Newest settings changes, with the admin who made them. */
export async function listAudit(hostelId: number, limit = 20) {
  const rows = await prisma.settingAuditLog.findMany({
    where: { hostelId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
  });
  const out = [];
  for (const row of rows) {
    let adminName: string | null = null;
    if (row.adminId) {
      const admin = await prisma.user.findUnique({ where: { id: row.adminId } });
      adminName = admin ? admin.fullName : null;
    }
    out.push({
      id: row.id,
      section: row.section,
      field: row.field,
      old_value: row.oldValue,
      new_value: row.newValue,
      admin_name: adminName,
      created_at: isoDateTime(row.createdAt),
    });
  }
  return out;
}

// --- Zod schemas mirroring app/schemas/admin/settings.py ---

export const PHONE_PATTERN = /^03\d{9}$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const URL_PATTERN = /^https?:\/\/\S+$/;

const optStr = (max: number) => z.string().max(max).nullish();
const optPattern = (pattern: RegExp) => z.string().regex(pattern).nullish();
const optInt = (min: number, max: number) => z.number().int().min(min).max(max).nullish();

export const generalSettingsSchema = z
  .object({
    name: z.string().min(3).max(200).nullish(),
    description: optStr(2000),
    address: optStr(500),
    contact_phone: optPattern(PHONE_PATTERN),
    whatsapp_number: optPattern(PHONE_PATTERN),
    email: optPattern(EMAIL_PATTERN),
    logo_url: z.string().max(500).regex(URL_PATTERN).nullish(),
    facilities: z.array(z.string()).max(30).nullish(),
    image_urls: z.array(z.string()).max(10).nullish(),
  })
  .superRefine((value, ctx) => {
    for (const item of value.facilities ?? []) {
      if (item.length > 100 || !item.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Each facility must be 1-100 characters",
        });
      }
    }
    for (const item of value.image_urls ?? []) {
      if (!URL_PATTERN.test(item) && !/^\/uploads\/hostel-photos\/[\w.-]+$/.test(item)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Each photo must be an uploaded photo or a link starting with http:// or https://",
        });
      }
    }
  });

export const rentSettingsSchema = z.object({
  default_monthly_rent: optInt(1, 1000000),
  grace_days: optInt(0, 30),
  default_ac_amount: optInt(0, 1000000),
  default_cooler_amount: optInt(0, 1000000),
  default_geyser_amount: optInt(0, 1000000),
});

export const securitySettingsSchema = z.object({
  security_standard: optInt(0, 10000000),
  notice_period_days: optInt(0, 90),
  checkout_rules: optStr(5000),
  refund_policy: optStr(5000),
  deduction_policy: optStr(5000),
  final_month_policy: optStr(5000),
});

export const policiesSchema = z.object({
  rules_text: optStr(5000),
  admission_requirements: optStr(5000),
  payment_policy: optStr(5000),
  notice_policy: optStr(5000),
  security_terms: optStr(5000),
  hostel_timings: optStr(5000),
});

const paymentAccountSchema = z
  .object({
    method: z.string(),
    account_title: optStr(200),
    provider_name: optStr(200),
    account_number: optStr(100),
    wallet_number: optPattern(PHONE_PATTERN),
    instructions: optStr(2000),
    is_active: z.boolean().nullish(),
  })
  .superRefine((value, ctx) => {
    if (!(PAYMENT_METHODS as readonly string[]).includes(value.method)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Unsupported payment method: ${value.method}`,
      });
    }
  });

export const paymentAccountsSchema = z
  .object({
    accounts: z.array(paymentAccountSchema).min(1).max(4),
  })
  .superRefine((value, ctx) => {
    const methods = value.accounts.map((a) => a.method);
    if (methods.length !== new Set(methods).size) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Each payment method can appear only once",
      });
    }
  });

export const accountSchema = z.object({
  full_name: z.string().min(3).max(200).nullish(),
  phone: optPattern(PHONE_PATTERN),
  email: z.union([emailSchema, z.literal(""), z.null()]).nullish()
    .transform((v) => (v === undefined ? undefined : v ?? "")),
  current_password: z.string().nullish(),
});

// Legacy full settings update; fields are optional now.
export const legacySettingsSchema = z.object({
  rent_duration_days: optInt(1, 365),
  grace_days: optInt(0, 30),
  security_standard: z.number().int().min(0).nullish(),
});
