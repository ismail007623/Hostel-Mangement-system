import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

// Seed the first admin (Qari Abdul Majeed) and the Taqwa hostel.
// Run once: npm run seed
//
// - Creates the hostel + settings (rent 30 days, grace 3, security 10000)
//   if they do not exist.
// - Creates admin user Qari Abdul Majeed, phone 03004493800, role admin.
// - Password comes from env SEED_ADMIN_PASSWORD (local dev default only).
//   Qari must change it after the first login.
// - Idempotent: running it again does NOT duplicate the hostel or admin.
//
// This is the ONLY way an admin account is created. There is no
// public admin signup; role never comes from a client payload.

const prisma = new PrismaClient();

const HOSTEL_NAME = "Taqwa Boys Hostel";
const HOSTEL_SLUG = "taqwa-boys-hostel";
const HOSTEL_ADDRESS = "5 UMT Rd, Block C2 Phase 1 Johar Town, Lahore 54770";
const ADMIN_NAME = "Qari Abdul Majeed";
const ADMIN_PHONE = process.env.SEED_ADMIN_PHONE ?? "03004493800";

async function main() {
  let hostel = await prisma.hostel.findUnique({ where: { slug: HOSTEL_SLUG } });
  if (!hostel) {
    hostel = await prisma.hostel.create({
      data: {
        name: HOSTEL_NAME,
        slug: HOSTEL_SLUG,
        address: HOSTEL_ADDRESS,
        contactPhone: ADMIN_PHONE,
        rentDurationDays: 30,
        graceDays: 3,
        securityStandard: 10000,
      },
    });
    console.log("Hostel created by seed.");
  }

  const admin = await prisma.user.findUnique({ where: { phone: ADMIN_PHONE } });
  if (!admin) {
    const password = process.env.SEED_ADMIN_PASSWORD ?? "Taqwa@123";
    await prisma.user.create({
      data: {
        hostelId: hostel.id,
        role: "admin",
        fullName: ADMIN_NAME,
        phone: ADMIN_PHONE,
        passwordHash: await bcrypt.hash(password, 12),
        isActive: true,
      },
    });
    console.log("Admin created by seed.");
  } else {
    console.log("Admin already exists, seed skipped creating it.");
  }

  console.log(
    `Seed done. Admin login phone: ${ADMIN_PHONE} (change the temporary password after first login).`,
  );
  console.log(
    "WARNING: default seed password is for local dev only. Set SEED_ADMIN_PASSWORD in .env for a real password.",
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
