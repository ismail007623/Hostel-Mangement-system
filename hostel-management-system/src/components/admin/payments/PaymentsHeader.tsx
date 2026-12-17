"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, MoreHorizontal, Plus } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuItem, IconButton } from "@/components/ui";
import { PageHeader } from "@/components/responsive/PageHeader";

export function PaymentsHeader({
  title,
  canExport,
  onExport,
  onRecord,
}: {
  title: string;
  canExport: boolean;
  onExport: () => void;
  onRecord: () => void;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setSlot(document.getElementById("admin-header-actions"));
  }, []);

  const mobileOverflow = (
    <DropdownMenu
      label="Payment page actions"
      trigger={<IconButton label="More actions" icon={MoreHorizontal} className="h-9 w-9 shrink-0" />}
    >
      <DropdownMenuItem icon={Download} onSelect={onExport} disabled={!canExport}>
        Export CSV
      </DropdownMenuItem>
      <DropdownMenuItem icon={Plus} onSelect={onRecord}>
        Record payment
      </DropdownMenuItem>
    </DropdownMenu>
  );

  return (
    <>
      {/* Portal overflow into shell header row (no extra row) */}
      {slot ? createPortal(mobileOverflow, slot) : null}

      {/* Desktop: existing header with visible actions */}
      <div className="hidden md:block">
        <PageHeader
          title={title}
          sub="Approve proofs, record cash, reverse mistakes, and download receipts."
          actions={
            <>
              <Button variant="secondary" icon={Download} onClick={onExport} disabled={!canExport} className="h-11">
                Export CSV
              </Button>
              <Button variant="primary" icon={Plus} onClick={onRecord} className="h-11">
                Record payment
              </Button>
            </>
          }
        />
      </div>
    </>
  );
}
