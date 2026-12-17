"use client";

import { Eye, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { waLink } from "@/lib/api";
import { IconButton } from "@/components/ui";

export function ResidentActions({
  name,
  phone,
  status,
  onView,
  onEdit,
  onDelete,
}: {
  name: string;
  phone: string;
  status: string;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const hasPhone = Boolean(phone?.trim());
  const canMutate = status !== "checked_out";

  return (
    <div className="relative z-10 flex items-center justify-center gap-1 overflow-visible">
      <IconButton
        label={`View ${name}`}
        icon={Eye}
        className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 lg:h-8 lg:w-8"
        onClick={onView}
      />
      <IconButton
        label={canMutate ? `Edit ${name}` : "Checked-out residents cannot be edited"}
        icon={Pencil}
        disabled={!canMutate}
        className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 disabled:opacity-40 lg:h-8 lg:w-8"
        onClick={onEdit}
      />
      <IconButton
        label={hasPhone ? `Remind ${name} on WhatsApp` : "No phone number"}
        icon={MessageCircle}
        disabled={!hasPhone}
        className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 disabled:opacity-40 lg:h-8 lg:w-8"
        onClick={() => {
          if (!hasPhone) return;
          window.open(waLink(phone), "_blank", "noopener");
        }}
      />
      <IconButton
        label={canMutate ? `Check out ${name}` : "Already checked out"}
        icon={Trash2}
        disabled={!canMutate}
        className="h-11 w-11 border-transparent bg-red-100 text-danger hover:bg-red-200 disabled:opacity-40 lg:h-8 lg:w-8"
        onClick={onDelete}
      />
    </div>
  );
}
