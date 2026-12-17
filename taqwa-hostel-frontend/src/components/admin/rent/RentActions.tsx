"use client";

import { Eye, HandCoins, MessageCircle, UserRound } from "lucide-react";
import { IconButton } from "@/components/ui";

export function RentActions({
  name,
  canRemind,
  onView,
  onRecord,
  onRemind,
  onProfile,
}: {
  name: string;
  canRemind: boolean;
  onView: () => void;
  onRecord: () => void;
  onRemind: () => void;
  onProfile: () => void;
}) {
  return (
    <div className="relative z-10 flex items-center justify-center gap-1 overflow-visible">
      <IconButton
        label={`View rent details for ${name}`}
        icon={Eye}
        className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 lg:h-8 lg:w-8"
        onClick={onView}
      />
      <IconButton
        label={`Record payment for ${name}`}
        icon={HandCoins}
        className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 lg:h-8 lg:w-8"
        onClick={onRecord}
      />
      <IconButton
        label={canRemind ? `Remind ${name} on WhatsApp` : "No WhatsApp link"}
        icon={MessageCircle}
        disabled={!canRemind}
        className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 disabled:opacity-40 lg:h-8 lg:w-8"
        onClick={onRemind}
      />
      <IconButton
        label={`View profile for ${name}`}
        icon={UserRound}
        className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 lg:h-8 lg:w-8"
        onClick={onProfile}
      />
    </div>
  );
}
