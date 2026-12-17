"use client";

import { Download, UserPlus } from "lucide-react";
import { Button } from "@/components/ui";
import { PageHeader } from "@/components/responsive/PageHeader";

export function ResidentsHeader({
  title,
  onExport,
  onAdd,
}: {
  title: string;
  onExport: () => void;
  onAdd: () => void;
}) {
  return (
    <PageHeader
      title={title}
      sub="Search, filter, and manage hostel residents."
      actions={
        <>
          <Button variant="secondary" icon={Download} onClick={onExport} className="h-11">
            Export CSV
          </Button>
          <Button variant="primary" icon={UserPlus} onClick={onAdd} className="h-11">
            Add resident
          </Button>
        </>
      }
    />
  );
}
