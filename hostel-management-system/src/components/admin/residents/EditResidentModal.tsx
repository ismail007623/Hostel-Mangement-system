"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BedSingle } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import type { PersonCardData } from "@/components/PersonCard";
import {
  Button,
  ErrorBox,
  Input,
  Modal,
  Select,
  useToast,
} from "@/components/ui";
import {
  CNIC_RE,
  maskCnic,
  maskPhone,
  type RoomEx,
  type Seat,
  type SeatLocation,
} from "./types";
import { isValidPhone, PHONE_MESSAGE } from "@/lib/phone";

export function EditResidentModal({
  person,
  allRooms,
  seatsByRoom,
  seatMap,
  onClose,
  onSaved,
}: {
  person: PersonCardData;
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
        (person.room_number ? loc.room === String(person.room_number) : true),
    );
    return match?.[0] ?? "";
  }, [person, seatMap]);


  const initialRoomId = useMemo(() => {
    if (!currentSeatId) return "";
    return String(seatMap[Number(currentSeatId)]?.roomId ?? "");
  }, [currentSeatId, seatMap]);

  const [fullName, setFullName] = useState(person.full_name);
  const [fatherName, setFatherName] = useState(person.father_name);
  const [phone, setPhone] = useState(person.phone);
  const [guardianPhone, setGuardianPhone] = useState(person.guardian_phone);
  const [cnic, setCnic] = useState(person.cnic_number ?? "");
  const [startDate, setStartDate] = useState(person.start_date);
  const [monthlyRent, setMonthlyRent] = useState(String(person.monthly_rent));
  const [securityPaid, setSecurityPaid] = useState(String(person.security_paid));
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
    setRoomId(initialRoomId);
    setSeatId(currentSeatId);
    setErrors({});
    setFormError("");
  }, [person, initialRoomId, currentSeatId]);

  const vacantCountByRoom = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const room of allRooms) {
      counts[room.id] = (seatsByRoom[room.id] ?? []).filter((s) => s.status === "vacant").length;
    }
    return counts;
  }, [allRooms, seatsByRoom]);

  const seatOptions = useMemo(() => {
    if (!roomId) return [] as Seat[];
    const seats = seatsByRoom[Number(roomId)] ?? [];
    return seats.filter((s) => s.status === "vacant" || String(s.id) === seatId || String(s.id) === currentSeatId);
  }, [seatsByRoom, roomId, seatId, currentSeatId]);

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (fullName.trim().length < 3) e.full_name = "Enter the full name (at least 3 letters).";
    if (fatherName.trim().length < 3) e.father_name = "Enter the father name (at least 3 letters).";
    if (!isValidPhone(phone)) e.phone = PHONE_MESSAGE;
    if (!isValidPhone(guardianPhone)) e.guardian_phone = PHONE_MESSAGE;
    if (!CNIC_RE.test(cnic.trim())) e.cnic = "CNIC must be 12345-1234567-1.";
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
        </div>

        <Select
          label="Room"
          value={roomId}
          onChange={(e) => {
            setRoomId(e.target.value);
            setSeatId(e.target.value === initialRoomId ? currentSeatId : "");
          }}
          options={[
            { value: "", label: "Pick a room" },
            ...allRooms.map((r) => {
              const vacant = vacantCountByRoom[r.id] ?? 0;
              const isCurrentRoom = String(r.id) === initialRoomId;
              return {
                value: String(r.id),
                label: isCurrentRoom
                  ? `Room ${r.room_number} · current`
                  : vacant > 0
                    ? `Room ${r.room_number} · ${vacant} seat${vacant === 1 ? "" : "s"} vacant`
                    : `Room ${r.room_number} · Full`,
                disabled: !isCurrentRoom && vacant === 0,
              };
            }),
          ]}
        />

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
