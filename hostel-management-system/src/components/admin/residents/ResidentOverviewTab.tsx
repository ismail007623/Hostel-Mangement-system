"use client";

import { Phone, User } from "lucide-react";
import { formatDate } from "@/lib/api";
import type { PersonCardData } from "@/components/PersonCard";
import { DetailRow, DetailSection } from "@/components/responsive/DetailRow";

export function ResidentOverviewTab({ person }: { person: PersonCardData }) {
  return (
    <div className="grid gap-3">
      <DetailSection title="Personal" card icon={User}>
        <DetailRow label="Father name" value={person.father_name} inline />
        {person.cnic_number ? <DetailRow label="CNIC" value={person.cnic_number} inline /> : null}
        <DetailRow label="Start date" value={formatDate(person.start_date)} inline />
      </DetailSection>

      <DetailSection title="Contact" card icon={Phone}>
        <DetailRow label="Phone" value={person.phone} inline />
        <DetailRow label="Guardian phone" value={person.guardian_phone} inline />
      </DetailSection>
    </div>
  );
}
