"use client";

import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui";
import { PageHeader } from "@/components/responsive/PageHeader";

export function ApplicationsHeader({ title, onInvite }: { title: string; onInvite: () => void }) {
  return (
    <PageHeader
      title={title}
      sub="Manage resident invitations and applications."
      actions={
        <Button variant="primary" icon={UserPlus} onClick={onInvite} className="h-11">
          Invite resident
        </Button>
      }
    />
  );
}
