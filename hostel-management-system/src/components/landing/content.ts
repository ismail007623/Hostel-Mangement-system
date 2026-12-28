export const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Pricing", href: "#pricing" },
  { label: "FAQs", href: "#faqs" },
] as const;

export const FEATURE_TABS = [
  {
    id: "rooms",
    label: "Rooms & seats",
    title: "Know which beds are filled before the day starts.",
    body: "Buildings, portions, rooms, and seats sit in one occupancy view. Vacant, occupied, and blocked beds stay visible, so you are not counting mattresses from a notebook.",
    points: [
      "Create rooms with seat counts and default rent",
      "Track AC, cooler, and geyser facilities per room",
      "Block a seat without losing the room record",
    ],
  },
  {
    id: "residents",
    label: "Residents",
    title: "Every resident record stays attached to a seat.",
    body: "Add residents directly or approve applications onto a vacant seat. Search by name, phone, or CNIC, transfer someone to another room, and keep extra charges on the same profile.",
    points: [
      "Invite applicants with a link, then approve or reject",
      "Keep CNIC, guardian phone, and start date together",
      "Export the resident list when you need a spreadsheet",
    ],
  },
  {
    id: "rent",
    label: "Rent & payments",
    title: "See who has paid, who is due, and what still needs review.",
    body: "Rent cycles follow each resident’s start date. Residents can submit a payment screenshot, and only approved amounts count as collected. Cash can still be recorded by the admin.",
    points: [
      "Due and paid lists with base rent plus extras",
      "WhatsApp reminder links for outstanding balances",
      "PDF receipts after a payment is approved",
    ],
  },
  {
    id: "dashboard",
    label: "Dashboard",
    title: "Open the morning with occupancy and collections, not guesswork.",
    body: "The dashboard shows residents, rooms, vacant seats, and this month’s rent position. Pending applications, payments, and profile edits stay in view so daily work does not slip.",
    points: [
      "Occupancy and collection figures from live records",
      "Monthly rent collected over the last six months",
      "Recent joins, departures, and approved payments",
    ],
  },
] as const;

export const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Set up the hostel",
    body: "Add buildings, rooms, and seats. Set default rent, grace days, payment accounts, and the house rules residents will see later.",
  },
  {
    step: "02",
    title: "Place residents on seats",
    body: "Add a resident yourself, or approve an application and assign a vacant seat. Transfers and extra charges stay on the same record.",
  },
  {
    step: "03",
    title: "Collect and review rent",
    body: "Rent cycles open from each start date. Record cash, or review the screenshot a resident uploaded, then approve, reject, or reverse with a reason.",
  },
  {
    step: "04",
    title: "Watch occupancy and collections",
    body: "Use the dashboard to see vacant seats, pending payments, and this month’s collected rent before the day gets busy.",
  },
] as const;

export const PLANS = [
  {
    id: "starter",
    name: "Starter",
    price: 1750,
    description: "For a single hostel that needs rooms, residents, and rent in one place.",
    cta: "Get Started",
    recommended: false,
    features: [
      "Rooms, seats, and occupancy",
      "Resident records and search",
      "Rent cycles and due lists",
      "Admin dashboard",
    ],
  },
  {
    id: "professional",
    name: "Professional",
    price: 2450,
    description: "For hostels that also take applications and review resident payments.",
    cta: "Get Started",
    recommended: true,
    features: [
      "Everything in Starter",
      "Applications and invite links",
      "Payment screenshot review",
      "PDF receipts",
      "Resident portal for rent and history",
    ],
  },
  {
    id: "business",
    name: "Business",
    price: 3230,
    description: "For operators who need the full admin trail around money and settings.",
    cta: "Get Started",
    recommended: false,
    features: [
      "Everything in Professional",
      "Resident CSV export",
      "Payment accounts and policies",
      "Settings audit log",
      "Extra charges and seat transfers",
    ],
  },
] as const;

export const FAQS = [
  {
    q: "How do we start using Hostel Munshi?",
    a: "Hostel Munshi currently uses an existing account. Log in with the phone number and password issued for the hostel. There is no public self-serve signup on this website yet.",
  },
  {
    q: "Can residents apply for a seat online?",
    a: "Yes. An applicant can submit the public application form, including through an invite link. Login starts only after the admin approves the application and assigns a seat.",
  },
  {
    q: "How does room and seat tracking work?",
    a: "Each room has a seat count. Seats can be vacant, occupied, or blocked. Occupancy on the dashboard is calculated from those seat records, not from a separate spreadsheet.",
  },
  {
    q: "How are hostel fees collected?",
    a: "Each resident has rent cycles based on their start date. A resident can upload a payment screenshot, or the admin can record a payment directly. Rent counts as collected only after approval. PDF receipts are available for approved payments.",
  },
  {
    q: "Can residents see their own rent?",
    a: "Yes. After approval, a resident can log in to view their room, current rent, payment history, and submit a payment for review.",
  },
  {
    q: "How is login secured?",
    a: "Passwords are stored as bcrypt hashes. Sessions use signed tokens, and the server checks the account role on each request. Admin pages and resident pages stay separate.",
  },
  {
    q: "Does it work on a phone?",
    a: "Yes. The admin and resident screens are built for phone and desktop use. The site can also be installed as a progressive web app on supported browsers.",
  },
  {
    q: "What do the prices on this page mean?",
    a: "The plans show monthly prices in Pakistani rupees for comparison. Online checkout is not available yet. If you already have an account, use Login.",
  },
] as const;