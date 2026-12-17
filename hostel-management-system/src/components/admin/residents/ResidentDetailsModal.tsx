"use client";

import { useState } from "react";
import { CalendarClock, Shield, Wallet } from "lucide-react";
import { formatDate, formatRs } from "@/lib/api";
import type { PersonCardData } from "@/components/PersonCard";
import type { ExtraCharge } from "@/components/ExtraCharges";
import { Modal, StatusPill } from "@/components/ui";
import { AccomChips } from "@/components/responsive/AccomChips";
import { CompactSummary } from "@/components/responsive/CompactSummary";
import { DetailIdentity } from "@/components/responsive/DetailIdentity";
import { SegmentedTabs } from "@/components/responsive/SegmentedTabs";
import { ResidentOverviewTab } from "./ResidentOverviewTab";
import { ResidentRentTab } from "./ResidentRentTab";
import { initials } from "./types";

type Tab = "overview" | "rent";

const TABS = [
  { id: "overview" as const, label: "Overview" },
  { id: "rent" as const, label: "Rent & Charges" },
];

export function ResidentDetailsModal({
  person,
  extras,
  onClose,
  onExtrasChanged,
}: {
  person: PersonCardData;
  extras: ExtraCharge[];
  onClose: () => void;
  onExtrasChanged: () => void;
}) {
  const [tab, setTab] = useState<Tab>("overview");
  const monthlyTotal = person.monthly_total ?? person.monthly_rent + (person.extras_total ?? 0);

  return (
    <Modal title="Resident Details" size="lg" variant="sheet" closeAffordance="close" onClose={onClose}>
      <div className="grid gap-3">
        <div className="rounded-card border border-line bg-white p-3.5">
          <DetailIdentity
            initials={initials(person.full_name)}
            title={person.full_name}
            status={
              <StatusPill
                status={person.status}
                label={person.status.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase())}
              />
            }
            statusPosition="end"
            subtitle={`Resident since ${formatDate(person.start_date)}`}
            avatarShape="square"
          />
        </div>

        <CompactSummary
          metrics={[
            { label: "Monthly Rent", value: formatRs(monthlyTotal), icon: Wallet },
            { label: "Security", value: formatRs(person.security_paid), icon: Shield },
            { label: "Next Due", value: formatDate(person.next_due_date), icon: CalendarClock },
          ]}
        />

        <SegmentedTabs tabs={TABS} value={tab} onChange={setTab} aria-label="Resident details" />

        <div role="tabpanel" className="grid gap-3">
          {tab === "overview" ? (
            <>
              {(person.building_name || person.room_number || person.seat_label) && (
                <section className="rounded-card border border-line bg-white p-3.5">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    Accommodation
                  </h3>
                  <AccomChips
                    building={person.building_name ?? undefined}
                    room={person.room_number ?? undefined}
                    seat={person.seat_label ?? undefined}
                    variant="tiles"
                  />
                </section>
              )}
              <ResidentOverviewTab person={person} />
            </>
          ) : (
            <ResidentRentTab
              residentId={person.id}
              baseRent={person.monthly_rent}
              extras={extras}
              onChanged={onExtrasChanged}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}
