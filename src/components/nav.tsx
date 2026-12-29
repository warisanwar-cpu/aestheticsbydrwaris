"use client";

import { BarChart3, CalendarDays, LayoutDashboard, MessagesSquare, RefreshCw, UserCog, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const groups = [
  { title: "", items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }] },
  {
    title: "Patients",
    items: [
      { href: "/inbox", label: "Inbox", icon: MessagesSquare },
      { href: "/appointments", label: "Appointments", icon: CalendarDays },
      { href: "/patients", label: "Patients", icon: Users },
    ],
  },
  { title: "Insights", items: [{ href: "/reports", label: "Reports", icon: BarChart3 }] },
];
const adminGroup = {
  title: "Admin",
  items: [
    { href: "/import", label: "Google data", icon: RefreshCw },
    { href: "/users", label: "Users", icon: UserCog },
  ],
};

export function Nav({ isAdmin, waiting, onNavigate }: { isAdmin: boolean; waiting: number; onNavigate: () => void }) {
  const path = usePathname();
  return (
    <nav className="-mr-2 mt-5 flex-1 space-y-4 overflow-y-auto pr-2">
      {(isAdmin ? [...groups, adminGroup] : groups).map((group) => (
        <div key={group.title}>
          {group.title && <p className="mb-1.5 px-3 text-xs font-semibold text-white/60">{group.title}</p>}
          <ul className="space-y-0.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`group flex min-h-10 items-center gap-3 rounded-2xl px-2.5 text-sm font-medium transition ${
                      active ? "bg-white/15 text-white" : "text-white/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className={`grid size-7 shrink-0 place-items-center rounded-full ${active ? "bg-brand-500 text-white" : "bg-white/10"}`}>
                      <Icon size={15} />
                    </span>
                    <span className="flex-1">{label}</span>
                    {href === "/inbox" && waiting > 0 && (
                      <span title="Waiting for a reply" className="grid min-w-5 place-items-center rounded-full bg-gold px-1.5 text-xs font-bold text-ink">{waiting}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
