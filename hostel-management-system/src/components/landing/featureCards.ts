import {
  BedDouble,
  Building2,
  CalendarDays,
  LayoutDashboard,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type LandingFeature = {
  icon: LucideIcon;
  title: string;
  description: string;
};

export const FEATURE_CARDS: readonly LandingFeature[] = [
  {
    icon: BedDouble,
    title: "Room & Bed Management",
    description:
      "Manage rooms, assign beds, and track occupied, vacant, and blocked seats from one place.",
  },
  {
    icon: Users,
    title: "Resident Management",
    description:
      "Keep resident information, room assignments, and individual records organized and easily accessible.",
  },
  {
    icon: CalendarDays,
    title: "Rent Management",
    description: "Manage monthly rent, track outstanding dues, and know exactly who needs to pay.",
  },
  {
    icon: Wallet,
    title: "Payment Tracking",
    description: "Record payments, review transaction history, and maintain accurate financial records.",
  },
  {
    icon: LayoutDashboard,
    title: "Smart Dashboard",
    description:
      "Get a clear overview of occupancy, rent collection, available beds, and pending payments.",
  },
  {
    icon: Building2,
    title: "Hostel Organization",
    description: "Organize buildings, portions, rooms, and facilities within a single connected system.",
  },
];