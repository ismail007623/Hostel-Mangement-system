"use client";

import { CheckCircle2, Eye, ReceiptText, RotateCcw, XCircle } from "lucide-react";
import { IconButton } from "@/components/ui";

export function PaymentActions({
  name,
  status,
  onView,
  onApprove,
  onReject,
  onReceipt,
  onReverse,
}: {
  name: string;
  status: string;
  onView: () => void;
  onApprove: () => void;
  onReject: () => void;
  onReceipt: () => void;
  onReverse: () => void;
}) {
  return (
    <div className="relative z-10 flex items-center justify-center gap-1 overflow-visible">
      <IconButton
        label={`View payment for ${name}`}
        icon={Eye}
        className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 lg:h-8 lg:w-8"
        onClick={onView}
      />
      {status === "pending" ? (
        <>
          <IconButton
            label={`Approve payment for ${name}`}
            icon={CheckCircle2}
            className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 lg:h-8 lg:w-8"
            onClick={onApprove}
          />
          <IconButton
            label={`Reject payment for ${name}`}
            icon={XCircle}
            className="h-11 w-11 border-transparent bg-red-100 text-danger hover:bg-red-200 lg:h-8 lg:w-8"
            onClick={onReject}
          />
        </>
      ) : null}
      {status === "approved" ? (
        <>
          <IconButton
            label={`Download receipt for ${name}`}
            icon={ReceiptText}
            className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 lg:h-8 lg:w-8"
            onClick={onReceipt}
          />
          <IconButton
            label={`Reverse payment for ${name}`}
            icon={RotateCcw}
            className="h-11 w-11 border-transparent bg-red-100 text-danger hover:bg-red-200 lg:h-8 lg:w-8"
            onClick={onReverse}
          />
        </>
      ) : null}
      {status === "reversed" ? (
        <IconButton
          label={`Download receipt for ${name}`}
          icon={ReceiptText}
          className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 lg:h-8 lg:w-8"
          onClick={onReceipt}
        />
      ) : null}
    </div>
  );
}
