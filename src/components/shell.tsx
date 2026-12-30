"use client";

import { LogOut, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { logout } from "@/app/(app)/actions";
import { ROLES, type Role } from "@/lib/roles";
import { Avatar } from "./avatar";
import { LiveRefresh } from "./live-refresh";
import { Nav } from "./nav";
import { Toasts } from "./toasts";

/** Dark menu on the left (a drawer on phones) and a bar with the account on top. */
export function Shell({
  clinic,
  user,
  waiting,
  unread,
  version,
  requests,
  children,
}: {
  clinic: { name: string; address: string; mapUrl: string };
  user: { name: string; role: Role };
  waiting: number;
  unread: number;
  version: string;
  requests: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh lg:pl-[272px]">
      {open && <div className="fixed inset-0 z-30 bg-ink/50 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`dark-panel fixed inset-y-3 left-3 z-40 flex w-[248px] flex-col rounded-3xl p-4 shadow-2xl ring-1 ring-white/10 transition-transform duration-300 lg:visible lg:translate-x-0 ${
          open ? "" : "invisible -translate-x-[110%]"
        }`}
      >
        <Link href="/" onClick={() => setOpen(false)} className="block rounded-2xl bg-white p-3">
          <Image src="/logo.webp" alt="Dr. Waris Anwar Aesthetics" width={350} height={86} priority unoptimized className="h-auto w-full" />
        </Link>
        <Nav role={user.role} waiting={waiting} unread={unread} requests={requests} onNavigate={() => setOpen(false)} />
        <button type="button" onClick={() => setOpen(false)} className="mt-3 flex min-h-10 items-center justify-center gap-2 rounded-2xl bg-white/10 text-sm lg:hidden">
          <X size={16} /> Close menu
        </button>
      </aside>

      <header className="sticky top-0 z-20 px-3 pt-3 sm:px-5 lg:px-6">
        <div className="card flex items-center gap-2 rounded-full! p-1.5">
          <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-brand-50 lg:hidden">
            <Menu size={20} />
          </button>
          <div className="min-w-0 flex-1 px-2 text-sm leading-tight lg:px-4">
            <p className="truncate font-semibold">{clinic.name}</p>
            <a href={clinic.mapUrl || undefined} target="_blank" rel="noreferrer" className="block truncate text-xs text-muted hover:text-brand-700 hover:underline">{clinic.address}</a>
          </div>
          <LiveRefresh version={version} />
          <Link href="/profile" title="My profile" aria-label="My profile" className="flex items-center gap-2 rounded-full text-sm transition hover:bg-brand-50 sm:pr-3">
            <Avatar name={user.name} size="size-9" />
            <span className="hidden leading-tight sm:block">
              <span className="block font-semibold">{user.name}</span>
              <span className="block text-xs text-muted">{ROLES[user.role].label}</span>
            </span>
          </Link>
          <form action={logout}>
            <button aria-label="Sign out" title="Sign out" className="grid size-10 place-items-center rounded-full text-muted hover:bg-brand-50 hover:text-brand-700">
              <LogOut size={18} />
            </button>
          </form>
        </div>
      </header>
      <Toasts />
      <main className="mx-auto max-w-[96rem] px-3 pt-6 pb-10 sm:px-5 lg:px-6">{children}</main>
    </div>
  );
}
