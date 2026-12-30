"use client";

import { Banknote, BarChart3, CalendarDays, CircleUserRound, ClipboardList, Columns3, HeartPulse, LayoutDashboard, MessageCircleQuestionMark, MessagesSquare, Settings, UserCog, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { readsChats, seesReports, type Role } from "@/lib/roles";

const groups = [
  { title: "", items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard, color: "bg-brand-500 text-white" }] },
  {
    title: "Clients",
    items: [
      { href: "/inbox", label: "Inbox", icon: MessagesSquare, color: "bg-gold text-ink" },
      { href: "/pipeline", label: "Pipeline", icon: Columns3, color: "bg-teal-600 text-white" },
      { href: "/appointments", label: "Appointments", icon: CalendarDays, color: "bg-sky text-white" },
      { href: "/visits", label: "Visits", icon: ClipboardList, color: "bg-lime-700 text-white" },
      { href: "/patients", label: "Clients", icon: Users, color: "bg-leaf text-white" },
      { href: "/patient-records", label: "Patients", icon: HeartPulse, color: "bg-pink-600 text-white" },
      { href: "/chat-requests", label: "Chat requests", icon: MessageCircleQuestionMark, color: "bg-amber-700 text-white" },
    ],
  },
];
const reportsGroup = { title: "Insights", items: [{ href: "/reports", label: "Reports", icon: BarChart3, color: "bg-plum text-white" }] };
// The Google data page (/import) is set up once and left out of the menu on purpose.
const adminItems = [{ href: "/payments", label: "Payments", icon: Banknote, color: "bg-emerald-700 text-white" }, { href: "/users", label: "Users", icon: UserCog, color: "bg-rose-600 text-white" }, { href: "/settings", label: "Settings", icon: Settings, color: "bg-slate-600 text-white" }];

const profileItem = { href: "/profile", label: "My profile", icon: CircleUserRound, color: "bg-cyan-700 text-white" };

export function Nav({ role, waiting, unread, requests, onNavigate }: { role: Role; waiting: number; unread: number; requests: number; onNavigate: () => void }) {
  const path = usePathname();
  const shown = [...groups, ...(seesReports(role) ? [reportsGroup] : []), { title: role === "admin" ? "Admin" : "Account", items: [...(role === "admin" ? adminItems : []), profileItem] }];
  return (
    <nav className="-mr-2 mt-5 flex-1 space-y-3 overflow-y-auto pr-2">
      {shown.map((group) => (
        <div key={group.title}>
          {group.title && <p className="mb-1.5 px-3 text-xs font-semibold text-white/60">{group.title}</p>}
          <ul className="space-y-0.5">
            {group.items.filter(({ href }) => href !== "/inbox" || readsChats(role)).map(({ href, label, icon: Icon, color }) => {
              const active = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`group flex min-h-9.5 items-center gap-3 rounded-2xl px-2.5 text-sm font-medium transition ${
                      active ? "bg-brand-600 text-white shadow-lg" : "text-white/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className={`grid size-7 shrink-0 place-items-center rounded-full ${active ? "bg-white text-brand-600" : color}`}>
                      <Icon size={15} />
                    </span>
                    <span className="flex-1">{label}</span>
                    {href === "/chat-requests" && requests > 0 && readsChats(role) && (
                      <span title="Doctors waiting for a chat" className="rounded-full bg-gold px-2 text-xs font-bold text-ink">{requests} new</span>
                    )}
                    {href === "/inbox" && unread > 0 && (
                      <span title="Chats with new messages" className="rounded-full bg-green-600 px-2 text-xs font-bold text-white">{unread} new</span>
                    )}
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
