import Link from "next/link";
import type { ReactNode } from "react";
import type { AppointmentStatus, Patient, Stage } from "@/db/schema";

export const stageLabels: Record<Stage, string> = {
  lead: "New lead",
  booked: "Booked",
  arrived: "At clinic",
  visited: "Visited",
  no_show: "No-show",
  closed: "Not interested",
};
export const statusLabels: Record<AppointmentStatus, string> = {
  scheduled: "Scheduled",
  arrived: "At clinic",
  visited: "Visited",
  no_show: "No-show",
  cancelled: "Cancelled",
};

export const sourceLabels: Record<Patient["source"], string> = {
  whatsapp: "WhatsApp",
  calendar: "Calendar",
  walk_in: "Walk-in",
  manual: "Added by staff",
};

const tones: Record<Stage | AppointmentStatus, string> = {
  lead: "bg-brand-100 text-brand-700",
  booked: "bg-blue-100 text-blue-800",
  scheduled: "bg-blue-100 text-blue-800",
  arrived: "bg-violet-100 text-violet-800",
  visited: "bg-green-100 text-green-800",
  no_show: "bg-amber-100 text-amber-900",
  cancelled: "bg-stone-200 text-stone-700",
  closed: "bg-stone-200 text-stone-700",
};

const Badge = ({ tone, children }: { tone: string; children: ReactNode }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${tone}`}>
    {children}
  </span>
);

export const StageBadge = ({ stage }: { stage: Stage }) => (
  <Badge tone={tones[stage]}>{stageLabels[stage]}</Badge>
);
export const StatusBadge = ({ status }: { status: AppointmentStatus }) => (
  <Badge tone={tones[status]}>{statusLabels[status]}</Badge>
);

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </div>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="px-4 py-8 text-center text-sm text-stone-600">{children}</p>
);

export function Tabs({ items }: { items: { href: string; label: string; active: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
            item.active
              ? "border-brand-600 bg-brand-600 text-white"
              : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
