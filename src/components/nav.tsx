"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Dashboard" },
  { href: "/inbox", label: "Inbox" },
  { href: "/appointments", label: "Appointments" },
  { href: "/patients", label: "Patients" },
];

export function Nav({ isAdmin, waiting }: { isAdmin: boolean; waiting: number }) {
  const path = usePathname();
  const items = isAdmin ? [...links, { href: "/users", label: "Users" }] : links;
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {items.map(({ href, label }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap ${
              active ? "bg-brand-50 text-brand-700" : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            {label}
            {href === "/inbox" && waiting > 0 && (
              <span className="rounded-full bg-brand-600 px-2 text-xs font-semibold text-white" title="Waiting for a reply">
                {waiting}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
