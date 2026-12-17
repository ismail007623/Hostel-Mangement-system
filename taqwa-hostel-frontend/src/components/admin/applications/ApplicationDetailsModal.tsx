"use client";

import { formatDate, formatRs } from "@/lib/api";
import type { PersonCardData } from "@/components/PersonCard";
import { Button, Loading, Modal, StatusPill } from "@/components/ui";
import { DetailActions } from "@/components/responsive/DetailActions";
import { DetailIdentity } from "@/components/responsive/DetailIdentity";
import { DetailRow, DetailSection } from "@/components/responsive/DetailRow";
import type { Application } from "./types";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function ApplicationDetailsModal({
  application,
  person,
  personLoading,
  statusLabel,
  onClose,
  onApprove,
  onReject,
}: {
  application: Application;
  person: PersonCardData | null;
  personLoading: boolean;
  statusLabel: (status: string) => string;
  onClose: () => void;
  onApprove: () => void;
  onReject: () => void;
}) {
  const pending = application.status === "pending";
  const personAccommodation = person
    ? [person.building_name, person.room_number ? `Room ${person.room_number}` : "", person.seat_label]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <Modal
      title="Application details"
      size="lg"
      variant="full"
      closeAffordance="back"
      onClose={onClose}
      footerClassName="!p-3 sm:!px-5 sm:!py-4"
      footer={
        <DetailActions>
          <Button variant="secondary" className="min-h-11 w-full sm:w-auto" onClick={onClose}>
            Close
          </Button>
          {pending ? (
            <>
              <Button variant="destructive" className="min-h-11 w-full sm:w-auto" onClick={onReject}>
                Reject
              </Button>
              <Button variant="primary" className="min-h-11 w-full sm:w-auto" onClick={onApprove}>
                Approve
              </Button>
            </>
          ) : null}
        </DetailActions>
      }
    >
      <div className="grid gap-4">
        <DetailIdentity
          initials={initials(application.full_name)}
          title={application.full_name}
          status={<StatusPill status={application.status} label={statusLabel(application.status)} />}
          meta={`Applied ${formatDate(application.created_at)}`}
        />

        <DetailSection title="Personal" columns={2}>
          <DetailRow label="Full name" value={application.full_name} />
          <DetailRow label="Father's name" value={application.father_name} />
          <DetailRow label="CNIC" value={application.cnic_number} />
          <DetailRow label="Source" value={application.source} />
        </DetailSection>

        <DetailSection title="Contact" columns={2}>
          <DetailRow label="Phone" value={application.phone} />
          <DetailRow label="Guardian phone" value={application.guardian_phone} />
        </DetailSection>

        <DetailSection title="Preferences & stated charges" columns={2}>
          <DetailRow label="Preferred accommodation" value={application.preferred_room_type ?? "—"} />
          <DetailRow label="Joining date (stated)" value={formatDate(application.start_date)} />
          <DetailRow label="Monthly rent (stated)" value={`${formatRs(application.monthly_rent)}/mo`} />
          <DetailRow label="Security (stated)" value={formatRs(application.security_paid)} />
        </DetailSection>

        {(application.reviewed_at || application.reject_reason) && (
          <DetailSection title="Review" columns={2}>
            {application.reviewed_at ? (
              <DetailRow label="Reviewed on" value={formatDate(application.reviewed_at)} />
            ) : null}
            {application.status === "rejected" && application.reject_reason ? (
              <DetailRow label="Rejection reason" value={application.reject_reason} />
            ) : null}
          </DetailSection>
        )}

        {personLoading ? <Loading label="Loading resident…" /> : null}
        {person ? (
          <DetailSection title="Linked resident">
            <DetailIdentity
              initials={initials(person.full_name)}
              title={person.full_name}
              status={<StatusPill status={person.status} />}
              meta={personAccommodation || person.phone}
              className="border-t border-line pt-2"
            />
          </DetailSection>
        ) : null}
      </div>
    </Modal>
  );
}
