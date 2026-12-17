"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BedSingle, Eye, EyeOff } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import type { PersonCardData } from "@/components/PersonCard";
import {
  Button,
  ErrorBox,
  Field,
  Input,
  Modal,
  Select,
  inputCls,
  useToast,
} from "@/components/ui";
import {
  CNIC_RE,
  PHONE_RE,
  maskCnic,
  maskPhone,
  type Building,
  type RoomEx,
  type Seat,
  type SeatLocation,
} from "./types";

export function EditResidentModal({
  person,
  buildings,
  allRooms,
  seatsByRoom,
  seatMap,
  onClose,
  onSaved,
}: {
  person: PersonCardData;
  buildings: Building[];
  allRooms: RoomEx[];
  seatsByRoom: Record<number, Seat[]>;
  seatMap: Record<number, SeatLocation>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useLang();
  const toast = useToast();

  const currentSeatId = useMemo(() => {
    if (person.seat_id != null) return String(person.seat_id);
    if (!person.seat_label && !person.room_number) return "";
    const match = Object.entries(seatMap).find(
      ([, loc]) =>
        loc.seat === person.seat_label &&
        (person.room_number ? loc.room === String(person.room_number) : true) &&
        (person.building_name ? loc.building === person.building_name : true),
    );
    return match?.[0] ?? "";
  }, [person, seatMap]);

  const initialBuildingId = useMemo(() => {
    if (!currentSeatId) return "";
    return String(seatMap[Number(currentSeatId)]?.buildingId ?? "");
  }, [currentSeatId, seatMap]);

  const initialRoomId = useMemo(() => {
    if (!currentSeatId) return "";
    return String(seatMap[Number(currentSeatId)]?.roomId ?? "");
  }, [currentSeatId, seatMap]);

  const [fullName, setFullName] = useState(person.full_name);
  const [fatherName, setFatherName] = useState(person.father_name);
  const [phone, setPhone] = useState(person.phone);
  const [guardianPhone, setGuardianPhone] = useState(person.guardian_phone);
  const [cnic, setCnic] = useState(person.cnic_number ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [startDate, setStartDate] = useState(person.start_date);
  const [monthlyRent, setMonthlyRent] = useState(String(person.monthly_rent));
  const [securityPaid, setSecurityPaid] = useState(String(person.security_paid));
  const [buildingId, setBuildingId] = useState(initialBuildingId);
  const [roomId, setRoomId] = useState(initialRoomId);
  const [seatId, setSeatId] = useState(currentSeatId);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(person.full_name);
    setFatherName(person.father_name);
    setPhone(person.phone);
    setGuardianPhone(person.guardian_phone);
    setCnic(person.cnic_number ?? "");
    setStartDate(person.start_date);
    setMonthlyRent(String(person.monthly_rent));
    setSecurityPaid(String(person.security_paid));
    setBuildingId(initialBuildingId);
    setRoomId(initialRoomId);
    setSeatId(currentSeatId);
    setPassword("");
    setErrors({});
    setFormError("");
  }, [person, initialBuildingId, initialRoomId, currentSeatId]);

  const roomsForBuilding = useMemo(
    () => (buildingId ? allRooms.filter((r) => r.buildingId === Number(buildingId)) : []),
    [allRooms, buildingId],
  );

  const seatOptions = useMemo(() => {
    if (!roomId) return [] as Seat[];
    const seats = seatsByRoom[Number(roomId)] ?? [];
    return seats.filter((s) => s.status === "vacant" || String(s.id) === seatId || String(s.id) === currentSeatId);
  }, [seatsByRoom, roomId, seatId, currentSeatId]);

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (fullName.trim().length < 3) e.full_name = "Enter the full name (at least 3 letters).";
    if (fatherName.trim().length < 3) e.father_name = "Enter the father name (at least 3 letters).";
    if (!PHONE_RE.test(phone.trim())) e.phone = "Phone must be 03XXXXXXXXX (11 digits).";
    if (!PHONE_RE.test(guardianPhone.trim())) e.guardian_phone = "Guardian phone must be 03XXXXXXXXX.";
    if (!CNIC_RE.test(cnic.trim())) e.cnic = "CNIC must be 12345-1234567-1.";
    if (password && password.length < 6) e.password = "Password must be at least 6 characters.";
    if (!startDate) e.start_date = "Pick a joining date.";
    if (!(Number(monthlyRent) > 0)) e.monthly_rent = "Monthly rent must be more than Rs 0.";
    if (Number(securityPaid) < 0) e.security_paid = "Security paid cannot be negative.";
    if (!seatId) e.seat = "Pick a seat.";
    return e;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSaving(true);
    setFormError("");
    try {
      const body: Record<string, unknown> = {
        full_name: fullName.trim(),
        father_name: fatherName.trim(),
        phone: phone.trim(),
        guardian_phone: guardianPhone.trim(),
        cnic_number: cnic.trim(),
        start_date: startDate,
        monthly_rent: Number(monthlyRent),
        security_paid: Number(securityPaid),
        seat_id: Number(seatId),
      };
      if (password.trim()) body.password = password.trim();
      await api(`/api/v1/admin/residents/${person.id}`, {
        method: "PUT",
        auth: true,
        body,
      });
      toast.success(t.saved);
      onSaved();
      onClose();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t.tryAgain;
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={`Edit ${person.full_name}`}
      size="lg"
      variant="full"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="edit-resident-form" loading={saving}>
            Save changes
          </Button>
        </>
      }
    >
      {formError ? <ErrorBox message={formError} /> : null}
      <form id="edit-resident-form" className="grid gap-4" onSubmit={submit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Full name" required value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.full_name} />
          <Input label="Father name" required value={fatherName} onChange={(e) => setFatherName(e.target.value)} error={errors.father_name} />
          <Input
            label="Phone"
            required
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(maskPhone(e.target.value))}
            error={errors.phone}
          />
          <Input
            label="Guardian phone"
            required
            inputMode="tel"
            value={guardianPhone}
            onChange={(e) => setGuardianPhone(maskPhone(e.target.value))}
            error={errors.guardian_phone}
          />
          <Input
            label="CNIC"
            required
            inputMode="numeric"
            value={cnic}
            onChange={(e) => setCnic(maskCnic(e.target.value))}
            error={errors.cnic}
          />
          <Field label="New password (optional)" error={errors.password} hint="Leave blank to keep the current password">
            <span className="relative block">
              <input
                className={`${inputCls} rounded-btn pr-11`}
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-btn p-1.5 text-muted hover:bg-page hover:text-ink"
              >
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
              </button>
            </span>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Building"
            value={buildingId}
            onChange={(e) => {
              setBuildingId(e.target.value);
              setRoomId("");
              setSeatId("");
            }}
            options={[
              { value: "", label: "Pick a building" },
              ...buildings.map((b) => ({ value: String(b.id), label: b.name })),
            ]}
          />
          <Select
            label="Room"
            value={roomId}
            disabled={!buildingId}
            onChange={(e) => {
              setRoomId(e.target.value);
              setSeatId("");
            }}
            options={[
              { value: "", label: buildingId ? "Pick a room" : "Pick a building first" },
              ...roomsForBuilding.map((r) => ({
                value: String(r.id),
                label: `Room ${r.room_number} · ${r.room_type}`,
              })),
            ]}
          />
        </div>

        <div>
          <p className="mb-1.5 text-sm font-semibold text-ink">Seat</p>
          {!roomId ? (
            <p className="text-sm text-muted">Pick a room to choose a seat.</p>
          ) : seatOptions.length === 0 ? (
            <p className="text-sm text-muted">No seats available in this room.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {seatOptions.map((s) => {
                const selected = seatId === String(s.id);
                const isCurrent = String(s.id) === currentSeatId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSeatId(String(s.id))}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-card border px-3 text-sm font-semibold transition-colors ${
                      selected
                        ? "border-brand bg-active text-brand"
                        : "border-line bg-white text-ink hover:border-brand/40"
                    }`}
                  >
                    <BedSingle className="h-4 w-4" aria-hidden />
                    {s.seat_label}
                    {isCurrent ? <span className="text-xs font-medium text-muted">(current)</span> : null}
                  </button>
                );
              })}
            </div>
          )}
          {errors.seat ? <p className="mt-1 text-xs font-medium text-danger">{errors.seat}</p> : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Joining date"
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            error={errors.start_date}
          />
          <Input
            label="Monthly rent (Rs)"
            type="number"
            min={1}
            required
            value={monthlyRent}
            onChange={(e) => setMonthlyRent(e.target.value)}
            error={errors.monthly_rent}
          />
          <Input
            label="Security paid (Rs)"
            type="number"
            min={0}
            value={securityPaid}
            onChange={(e) => setSecurityPaid(e.target.value)}
            error={errors.security_paid}
          />
        </div>
      </form>
    </Modal>
  );
}
