import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  Clock,
  Coins,
  FileText,
  FolderKanban,
  HelpCircle,
  House,
  LayoutDashboard,
  Layers,
  LifeBuoy,
  Settings,
  Shield,
  Tag,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";

type IconProps = {
  name: string;
  size?: number;
  label?: string;
  className?: string;
  invert?: boolean;
};

const ICONS: Record<string, LucideIcon> = {
  "arrow-right": ArrowRight,
  "book-demo": FileText,
  "prevent-revenue-loss": Shield,
  "save-time": Clock,
  "stay-organized": FolderKanban,
  admin: CircleUserRound,
  approved: BadgeCheck,
  check: Check,
  "chevron-down": ChevronDown,
  "chevron-right": ChevronRight,
  coins: Coins,
  dashboard: LayoutDashboard,
  faq: HelpCircle,
  "hostel-logo": House,
  layers: Layers,
  lightning: Zap,
  notifications: Bell,
  payments: Banknote,
  pricing: Tag,
  rent: Wallet,
  reports: FileText,
  residents: Users,
  rooms: Building2,
  settings: Settings,
  support: LifeBuoy,
};

export default function Icon({ name, size = 20, label, className = "", invert = false }: IconProps) {
  const Glyph = ICONS[name] ?? FileText;

  return (
    <Glyph
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={`shrink-0 ${invert ? "text-white" : "text-[#087F5B]"} ${className}`}
      size={size}
      strokeWidth={2.25}
    />
  );
}
