"use client";

import { Check, Eye, X } from "lucide-react";
import { IconButton } from "@/components/ui";

export function ApplicationActions({
  name,
  status,
  onView,
  onApprove,
  onReject,
}: {
  name: string;
  status: string;
  onView: () => void;
  onApprove: () => void;
  onReject: () => void;
}) {
  const pending = status === "pending";

  return (
    <div className="relative z-10 flex items-center justify-center gap-1 overflow-visible">
      <IconButton
        label={`View ${name}`}
        icon={Eye}
        className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 lg:h-8 lg:w-8"
        onClick={onView}
      />
      {pending ? (
        <>
          <IconButton
            label={`Approve ${name}`}
            icon={Check}
            className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 lg:h-8 lg:w-8"
            onClick={onApprove}
          />
          <IconButton
            label={`Reject ${name}`}
            icon={X}
            className="h-11 w-11 border-transparent bg-red-100 text-danger hover:bg-red-200 lg:h-8 lg:w-8"
            onClick={onReject}
          />
        </>
      ) : null}
    </div>
  );
}
