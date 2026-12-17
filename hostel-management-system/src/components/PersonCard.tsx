/* Person card: compact read-only profile for secondary surfaces
   (e.g. application approval success). Admin detail views use
   ResidentDetailsModal instead. */

import { formatDate, formatRs } from "@/lib/api";
import { StatusPill } from "./ui";
import { DetailRow } from "@/components/responsive/DetailRow";
import { extrasTotal, type ExtraCharge } from "./ExtraCharges";

export interface PersonCardData {
  id: number;
  full_name: string;
  father_name: string;
  phone: string;
  guardian_phone: string;
  cnic_number?: string;
  start_date: string;
  next_due_date: string;
  monthly_rent: number;
  extras?: ExtraCharge[];
  extras_total?: number;
  monthly_total?: number;
  security_paid: number;
  status: string;
  seat_id?: number | null;
  building_name?: string | null;
  portion_name?: string | null;
  room_number?: string | null;
  seat_label?: string | null;
}

export default function PersonCard({ person }: { person: PersonCardData }) {
  const room = [person.building_name, person.portion_name, person.room_number ? `Room ${person.room_number}` : "", person.seat_label]
    .filter(Boolean)
    .join(" · ");
  const monthlyTotal =
    person.monthly_total ?? person.monthly_rent + (person.extras_total ?? extrasTotal(person.extras));

  return (
    <div className="grid gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-lg font-semibold text-ink">{person.full_name}</h3>
          {room ? <p className="mt-0.5 break-words text-sm text-muted">{room}</p> : null}
        </div>
        <StatusPill status={person.status} />
      </div>
      <dl>
        <DetailRow label="Father name" value={person.father_name} />
        <DetailRow label="Phone" value={person.phone} />
        <DetailRow label="Guardian phone" value={person.guardian_phone} />
        <DetailRow label="Start date" value={formatDate(person.start_date)} />
        <DetailRow label="Security paid" value={formatRs(person.security_paid)} />
        <DetailRow label="Base rent" value={formatRs(person.monthly_rent)} />
        <DetailRow label="Monthly total" value={formatRs(monthlyTotal)} emphasize />
        <DetailRow label="Next due" value={formatDate(person.next_due_date)} />
      </dl>
    </div>
  );
}
