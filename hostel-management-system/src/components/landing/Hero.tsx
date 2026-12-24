import Link from "next/link";
import Icon from "./Icon";

const SIDEBAR = [
  { icon: "dashboard", label: "Dashboard", active: true },
  { icon: "rooms", label: "Rooms" },
  { icon: "residents", label: "Residents" },
  { icon: "payments", label: "Payments" },
  { icon: "rent", label: "Rent" },
  { icon: "reports", label: "Reports" },
  { icon: "settings", label: "Settings" },
];

const STATS = [
  { icon: "rooms", value: "120", label: "Total Rooms", amber: false },
  { icon: "residents", value: "114", label: "Occupied", amber: false },
  { icon: "layers", value: "6", label: "Vacant", amber: true },
  { icon: "coins", value: "Rs 9,12,000", label: "Collected (This Month)", amber: false },
];

const BARS = [38, 58, 46, 72, 62, 88];
const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const PAYMENTS = [
  { initials: "AR", name: "Ali Raza", amount: "Rs 8,000" },
  { initials: "AH", name: "Ali Hassan", amount: "Rs 8,000" },
  { initials: "FA", name: "Faizan Ali", amount: "Rs 8,000" },
];

const BENEFITS = [
  { icon: "save-time", label: "Save Time" },
  { icon: "prevent-revenue-loss", label: "Prevent Revenue Loss" },
  { icon: "stay-organized", label: "Stay Organized" },
];

function Underline() {
  return (
    <svg
      className="absolute -bottom-1 left-0 w-full"
      viewBox="0 0 300 12"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d="M3 9 C 80 3, 220 3, 297 8" fill="none" stroke="#12A35F" strokeWidth="4" strokeLinecap="round" opacity="0.55" />
    </svg>
  );
}

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-white to-[#EFF9F2]">
      {/* soft mint abstract curves */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-48 -top-64 h-[760px] w-[760px] rounded-full bg-[radial-gradient(closest-side,rgba(18,163,95,0.20),rgba(18,163,95,0.05)_70%,transparent)]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-72 -left-56 h-[540px] w-[540px] rounded-full bg-[radial-gradient(closest-side,rgba(18,163,95,0.14),transparent)]" />
      <svg aria-hidden="true" className="pointer-events-none absolute right-0 top-16 hidden w-[58%] opacity-70 lg:block" viewBox="0 0 800 560" fill="none">
        <path d="M120 560 C 60 320, 260 90, 520 40 C 660 14, 760 60, 800 40 L800 560 Z" fill="#DFF3E6" opacity="0.55" />
        <path d="M240 560 C 200 360, 360 160, 580 110 C 690 86, 760 120, 800 105 L800 560 Z" fill="#CDEEDB" opacity="0.5" />
      </svg>

      <div className="relative mx-auto grid max-w-[1440px] items-center gap-14 px-5 py-16 sm:px-8 lg:min-h-[690px] lg:grid-cols-[45%_55%] lg:gap-10 lg:px-12 lg:py-20">
        {/* Left: content */}
        <div className="max-w-[580px]">
          <span className="landing-rise inline-flex items-center gap-2 rounded-full bg-[#E8F5EE] px-4 py-2 text-[13.5px] font-semibold text-[#103C30]">
            <Icon name="lightning" size={15} />
            Hostel Management Platform
          </span>

          <h1 className="landing-rise landing-d1 mt-7 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[42px] font-extrabold leading-[1.07] tracking-[-0.03em] text-[#10231F] sm:text-[54px] xl:text-[62px]">
            Run Your Hostel
            <br />
            <span className="relative inline-block text-[#087F5B]">
              Smartly
              <Underline />
            </span>{" "}
            &amp;{" "}
            <span className="relative inline-block text-[#087F5B]">
              Effortlessly
              <Underline />
            </span>
          </h1>

          <p className="landing-rise landing-d2 mt-6 max-w-[500px] text-[18px] leading-[1.66] text-[#526560]">
            Manage rooms, residents, rent, and payments from one powerful platform. Less paperwork, no more chaos.
          </p>

          <div className="landing-rise landing-d3 mt-9 flex flex-wrap gap-3.5">
            <Link
              href="/login"
              className="inline-flex items-center gap-2.5 rounded-[14px] bg-gradient-to-br from-[#0E9F6E] to-[#076B45] px-8 py-4 text-base font-semibold text-white shadow-[0_12px_28px_-8px_rgba(8,127,91,0.55)] transition hover:-translate-y-px hover:shadow-[0_16px_34px_-8px_rgba(8,127,91,0.6)]"
            >
              Get Started
              <Icon name="arrow-right" size={17} invert />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2.5 rounded-[14px] border border-[#CFE3D6] bg-white px-8 py-4 text-base font-semibold text-[#10231F] transition hover:border-[#087F5B] hover:bg-[#E8F5EE]"
            >
              <Icon name="book-demo" size={18} />
              Book a Demo
            </a>
          </div>

          <div className="landing-rise landing-d4 mt-11 flex flex-wrap">
            {BENEFITS.map((b, i) => (
              <div
                key={b.label}
                className={`flex items-center gap-2.5 text-[14.5px] font-semibold text-[#10231F] ${
                  i < BENEFITS.length - 1 ? "mr-6 border-r border-[#D8EADF] pr-6" : ""
                }`}
              >
                <Icon name={b.icon} size={21} />
                {b.label}
              </div>
            ))}
          </div>
        </div>

        {/* Right: dashboard visualization */}
        <div className="landing-rise landing-d2 relative">
          <div className="rounded-[26px] border border-[#DCEEE2] bg-white p-3.5 shadow-[0_30px_70px_-24px_rgba(11,46,36,0.35),0_10px_28px_-10px_rgba(11,46,36,0.16)] transition-transform duration-700 [transform:perspective(1400px)_rotateY(-3deg)_rotateX(1deg)] hover:[transform:perspective(1400px)_rotateY(0deg)_rotateX(0deg)] max-lg:[transform:none]">
            <div className="grid overflow-hidden rounded-[18px] border border-[#DCE7E2] bg-[#FCFEFC] sm:grid-cols-[172px_1fr]">
              {/* Sidebar */}
              <aside className="hidden flex-col bg-gradient-to-b from-[#0C4A36] to-[#083324] px-3 py-5 sm:flex">
                <div className="flex items-center gap-2 px-2 pb-5 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-sm font-extrabold text-white">
                  <Icon name="hostel-logo" size={26} invert />
                  Hostel Munshi
                </div>
                {SIDEBAR.map((item) => (
                  <span
                    key={item.label}
                    className={`mb-0.5 flex items-center gap-2.5 rounded-[9px] px-3 py-2.5 text-[13.5px] font-medium ${
                      item.active ? "bg-[#12A35F] text-white" : "text-[#C4E2D2]"
                    }`}
                  >
                    <Icon name={item.icon} size={16} invert />
                    {item.label}
                  </span>
                ))}
              </aside>

              {/* Main panel */}
              <div className="p-5 sm:p-6">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[19px] font-extrabold tracking-[-0.02em] text-[#10231F]">
                      Dashboard
                    </h2>
                    <p className="mt-0.5 text-[12.5px] text-[#526560]">Here&apos;s your hostel at a glance.</p>
                  </div>
                  <div className="flex items-center gap-3.5">
                    <Icon name="notifications" size={20} label="Notifications" />
                    <span className="flex items-center gap-1.5 rounded-[10px] border border-[#DCE7E2] px-3 py-1.5 text-[13px] font-semibold text-[#10231F]">
                      <Icon name="admin" size={16} />
                      Admin
                      <Icon name="chevron-down" size={12} />
                    </span>
                  </div>
                </div>

                <div className="mb-3 grid grid-cols-2 gap-2.5 xl:grid-cols-4">
                  {STATS.map((s) => (
                    <div key={s.label} className="rounded-[14px] border border-[#DCE7E2] bg-white p-3.5">
                      <span className={`mb-2.5 grid h-[34px] w-[34px] place-items-center rounded-[10px] ${s.amber ? "bg-[#FDF0E4]" : "bg-[#E8F5EE]"}`}>
                        <Icon name={s.icon} size={18} />
                      </span>
                      <b className="block font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[19px] font-extrabold tracking-[-0.02em] text-[#10231F]">
                        {s.value}
                      </b>
                      <span className="text-[11px] font-medium text-[#526560]">{s.label}</span>
                    </div>
                  ))}
                </div>

                <div className="grid gap-2.5 xl:grid-cols-[1.25fr_1fr]">
                  <div className="rounded-[14px] border border-[#DCE7E2] bg-white p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <b className="text-[13.5px] text-[#10231F]">Rent Collection</b>
                      <span className="flex items-center gap-1 text-[11.5px] font-semibold text-[#526560]">
                        This Month
                        <Icon name="chevron-down" size={12} />
                      </span>
                    </div>
                    <div className="flex h-24 items-end gap-3 px-1">
                      {BARS.map((h, i) => (
                        <div
                          key={MONTHS[i]}
                          className="flex-1 rounded-t-md bg-gradient-to-b from-[#2BC47C] to-[#087F5B]"
                          style={{ height: `${h}%` }}
                        />
                      ))}
                    </div>
                    <div className="mt-2 flex gap-3 px-1">
                      {MONTHS.map((m) => (
                        <span key={m} className="flex-1 text-center text-[10.5px] font-semibold text-[#526560]">
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-[14px] border border-[#DCE7E2] bg-white p-4">
                    <div className="mb-1 flex items-center justify-between">
                      <b className="text-[13.5px] text-[#10231F]">Recent Payments</b>
                      <Icon name="chevron-right" size={13} />
                    </div>
                    {PAYMENTS.map((p, i) => (
                      <div key={p.name} className={`flex items-center gap-2.5 py-2.5 ${i > 0 ? "border-t border-[#EFF6F1]" : ""}`}>
                        <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[#E8F5EE] text-[10.5px] font-bold text-[#103C30]">
                          {p.initials}
                        </span>
                        <div>
                          <b className="block text-[12.5px] leading-tight text-[#10231F]">{p.name}</b>
                          <small className="text-[11px] text-[#526560]">{p.amount}</small>
                        </div>
                        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#E8F5EE] px-2.5 py-1 text-[10.5px] font-bold text-[#087F5B]">
                          <Icon name="approved" size={11} />
                          Approved
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
