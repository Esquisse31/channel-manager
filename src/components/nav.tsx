"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS: Record<string, string> = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  cal: "M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  broom: "M14 4l6 6M4 20l7-7m-1-4 5 5-3 3c-2 2-5 2-7 1 0 0 1-1 1-3s1-3 2-4z",
  msg: "M4 5h16v11H8l-4 4z",
  house: "M4 21V9l8-6 8 6v12M9 21v-6h6v6",
  file: "M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  bars: "M4 5h16M4 19h16M7 9h8v2H7zM11 13h8v2h-8z",
  chart: "M4 20V10m6 10V4m6 16v-7m4 7H2",
  euro: "M17 6.5A6 6 0 1 0 17 17.5M5 10h9M5 14h9",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
};

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0">
      <path d={d} />
    </svg>
  );
}

const ITEMS = [
  { href: "/", label: "Aujourd'hui", short: "Aujourd'hui", icon: "home", mobile: true },
  { href: "/planning", label: "Planning", short: "Planning", icon: "bars", mobile: true },
  { href: "/reservations", label: "Réservations", short: "Résas", icon: "list", mobile: true },
  { href: "/menages", label: "Ménages", short: "Ménages", icon: "broom", mobile: true },
  { href: "/calendrier", label: "Calendrier du mois", short: "Mois", icon: "cal", mobile: false },
  { href: "/tarifs", label: "Tarifs conseillés", short: "Tarifs", icon: "euro", mobile: false },
  { href: "/statistiques", label: "Statistiques", short: "Stats", icon: "chart", mobile: false },
  { href: "/emails", label: "E-mails automatiques", short: "E-mails", icon: "mail", mobile: false },
  { href: "/messages", label: "Messages", short: "Messages", icon: "msg", mobile: false },
  { href: "/logements", label: "Logements & synchro", short: "Logements", icon: "house", mobile: false },
  { href: "/export", label: "Export CSV", short: "Export", icon: "file", mobile: false },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function Sidebar({ logout }: { logout: React.ReactNode }) {
  const path = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
      <Link href="/" className="mb-6 flex items-center gap-2 px-2 font-semibold">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">⌂</span>
        Channel Manager
      </Link>
      <nav className="flex flex-1 flex-col gap-0.5">
        {ITEMS.map((it) => (
          <Link
            key={it.href}
            href={it.href}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive(path, it.href) ? "bg-slate-100 font-medium text-slate-900" : "text-slate-600 hover:bg-slate-50"}`}
          >
            <Icon d={ICONS[it.icon]} />
            {it.label}
          </Link>
        ))}
      </nav>
      {logout}
    </aside>
  );
}

export function BottomNav() {
  const path = usePathname();
  const items = [...ITEMS.filter((i) => i.mobile), { href: "/plus", label: "Plus", short: "Plus", icon: "more", mobile: true }];
  const moreActive = ITEMS.some((i) => !i.mobile && isActive(path, i.href)) || path.startsWith("/plus");
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      {items.map((it) => {
        const active = it.href === "/plus" ? moreActive : isActive(path, it.href);
        return (
          <Link key={it.href} href={it.href} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active ? "text-slate-900" : "text-slate-500"}`}>
            <Icon d={ICONS[it.icon]} />
            {it.short}
          </Link>
        );
      })}
    </nav>
  );
}
