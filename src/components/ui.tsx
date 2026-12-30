import { fromAway } from "@/lib/clinic";
import type { Kind } from "@/lib/queries";
import { Inbox, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Appointment, AppointmentStatus, Patient, Stage } from "@/db/schema";
import { INTERESTS, type Interest } from "@/lib/ai-labels";
import { ROLES, type Role } from "@/lib/roles";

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
  cancelled: "bg-ink/8 text-ink",
  closed: "bg-ink/8 text-ink",
};

export const stageTone: Record<Stage, string> = {
  lead: "tone-orange",
  booked: "tone-blue",
  arrived: "tone-violet",
  visited: "tone-green",
  no_show: "tone-gold",
  closed: "tone-grey",
};

export const statusTone: Record<AppointmentStatus, string> = {
  scheduled: "tone-blue",
  arrived: "tone-violet",
  visited: "tone-green",
  no_show: "tone-gold",
  cancelled: "tone-grey",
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

const roleTones: Record<Role, string> = {
  admin: "bg-brand-100 text-brand-700",
  doctor: "bg-violet-100 text-violet-800",
  staff: "bg-blue-100 text-blue-800",
};
export const RoleBadge = ({ role }: { role: Role }) => <Badge tone={roleTones[role]}>{ROLES[role].label}</Badge>;

export const kinds: Record<Kind, { label: string; plural: string; tone: string }> = {
  inquiry: { label: "Inquiry", plural: "Inquiries", tone: "bg-blue-100 text-blue-900" },
  client: { label: "Client", plural: "Clients", tone: "bg-gold text-ink" },
  patient: { label: "Patient", plural: "Patients", tone: "bg-green-700 text-white" },
};
export const KindBadge = ({ kind }: { kind: Kind }) => <Badge tone={kinds[kind].tone}>{kinds[kind].label}</Badge>;

const interestTones: Record<Interest, string> = {
  hot: "bg-brand-600 text-white",
  warm: "bg-gold text-ink",
  cold: "bg-blue-100 text-blue-800",
};
export const InterestBadge = ({ interest }: { interest: Interest }) => <Badge tone={interestTones[interest]}>{INTERESTS[interest]} lead</Badge>;

/** Every visit is in Lahore, so staff should know who has to travel. */
export const TravelBadge = ({ city }: { city: string | null }) => (fromAway(city) ? <Badge tone="bg-violet-100 text-violet-900">From {city}</Badge> : null);

/** Where a coming booking stands with the confirmation call. */
export function CallBadge({ visit }: { visit: Pick<Appointment, "status" | "startsAt" | "callResult"> }) {
  if (visit.status !== "scheduled") return null;
  if (visit.callResult === "confirmed") return <Badge tone="bg-green-100 text-green-800">Confirmed</Badge>;
  if (visit.startsAt < new Date()) return null;
  return visit.callResult === "no_answer" ? (
    <Badge tone="bg-amber-100 text-amber-900">No answer</Badge>
  ) : (
    <Badge tone="bg-brand-100 text-brand-700">Not called</Badge>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex animate-reveal flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-stretch gap-3">
        <span aria-hidden className="w-1 shrink-0 rounded-full bg-gradient-to-b from-brand-500 to-gold" />
        <h1 className="min-w-0 text-2xl font-bold tracking-tight break-words sm:text-3xl">{title}</h1>
      </div>
      {children}
    </div>
  );
}

export type Tone = "orange" | "gold" | "blue" | "green" | "violet" | "grey";
const toneClass: Record<Tone, string> = {
  orange: "tone-orange",
  gold: "tone-gold",
  blue: "tone-blue",
  green: "tone-green",
  violet: "tone-violet",
  grey: "tone-grey",
};

const IconBox = ({ icon: Icon }: { icon: LucideIcon }) => (
  <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-xl bg-white/25">
    <Icon size={17} />
  </span>
);

export function StatTile({ label, value, icon: Icon, tone, href }: { label: string; value: string | number; icon: LucideIcon; tone: Tone; href?: string }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/25"><Icon size={19} /></span>
      </span>
      <span className={`mt-2 block font-bold tracking-tight ${String(value).length > 7 ? "text-xl leading-10 sm:text-2xl sm:leading-10" : "text-4xl"}`}>{value}</span>
    </>
  );
  const shape = `tone-tile block animate-reveal rounded-3xl p-4 sm:p-5 ${toneClass[tone]}`;
  return href ? <Link href={href} className={`${shape} transition hover:-translate-y-0.5`}>{body}</Link> : <div className={shape}>{body}</div>;
}

export function Section({
  title,
  icon,
  tone = "orange",
  aside,
  children,
}: {
  title: string;
  icon: LucideIcon;
  tone?: Tone;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`card tone-card min-w-0 animate-reveal overflow-clip ${toneClass[tone]}`}>
      <div className="tone-solid flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-t-[1.4rem] px-4 py-2 [&_.text-muted]:text-current! [&_a:not(.btn)]:text-current!">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconBox icon={icon} />
          <h2 className="min-w-0 font-semibold break-words">{title}</h2>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-muted">
    <span aria-hidden className="grid size-11 place-items-center rounded-2xl bg-brand-100 text-brand-700"><Inbox size={20} /></span>
    <p>{children}</p>
  </div>
);

export function Tabs({ items }: { items: { href: string; label: string; active: boolean }[] }) {
  return (
    <div className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-full border border-ink/10 bg-ink/5 p-1">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`flex min-h-9 shrink-0 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition ${
            item.active ? "bg-ink text-white shadow-md" : "text-muted hover:text-ink"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
