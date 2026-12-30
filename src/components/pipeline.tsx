import { QuickForm } from "@/components/quick-form";
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { markArrived } from "@/app/(app)/actions";
import { db } from "@/db";
import { appointments, insights, patients, type Appointment, type Patient } from "@/db/schema";
import type { Interest } from "@/lib/ai-labels";
import { formatPhone } from "@/lib/phone";
import { kind } from "@/lib/queries";
import { clinicDay, dayRange, formatDate, formatTime, shiftDay } from "@/lib/time";
import { StatusButton } from "./appointment-list";
import { Avatar } from "./avatar";
import { InquiryBadge } from "./inquiry";
import { CallBadge, Empty, sourceLabels, TravelBadge } from "./ui";

/** From the first message to the visit. Bookings whose day has passed wait for staff to say who came. */
export const STEPS = {
  inquiry: { label: "Inquiry", hint: "Sent a message", tone: "tone-gold" },
  client: { label: "Client", hint: "Interested, not booked", tone: "tone-orange" },
  booked: { label: "Booked", hint: "Appointment coming", tone: "tone-blue" },
  unmarked: { label: "Not marked", hint: "Day passed: did they come?", tone: "tone-grey" },
  arrived: { label: "At clinic", hint: "Here now", tone: "tone-violet" },
  visited: { label: "Visited", hint: "Visit done", tone: "tone-green" },
  no_show: { label: "No-show", hint: "Did not come", tone: "tone-red" },
} as const;
export type Step = keyof typeof STEPS;
export const stepKeys = Object.keys(STEPS) as Step[];

const todayStart = () => sql`${dayRange(clinicDay()).start.toISOString()}::timestamptz`;
// Table names are written out: Drizzle would shorten them inside these subqueries.
const nextVisit = () => sql`(select min(a.starts_at) from appointments a where a.patient_id = patients.id and a.status = 'scheduled' and a.starts_at >= ${todayStart()})`;
const lastVisit = (status: string) => sql`(select max(a.starts_at) from appointments a where a.patient_id = patients.id and a.status = ${status})`;

const conditions = (): Record<Step, SQL> => ({
  inquiry: sql`(patients.stage = 'lead' and ${kind} = 'inquiry')`,
  client: sql`(patients.stage = 'lead' and ${kind} <> 'inquiry')`,
  booked: sql`(patients.stage = 'booked' and ${nextVisit()} is not null)`,
  unmarked: sql`(patients.stage = 'booked' and ${nextVisit()} is null)`,
  arrived: sql`patients.stage = 'arrived'`,
  visited: sql`patients.stage = 'visited'`,
  no_show: sql`patients.stage = 'no_show'`,
});

const order = (step: Step): SQL[] => {
  const wrote = desc(sql`coalesce(${patients.lastMessageAt}, ${patients.createdAt})`);
  if (step === "inquiry") return [wrote];
  if (step === "client") return [sql`${insights.interest} is distinct from 'hot'`, wrote];
  if (step === "booked") return [asc(nextVisit())];
  return [desc(lastVisit(step === "unmarked" ? "scheduled" : step))];
};

export function pipelineSearch(q: string) {
  if (!q) return undefined;
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  return or(ilike(patients.name, like), ilike(patients.treatment, like), digits.length >= 3 ? ilike(patients.phone, `%${digits}%`) : undefined);
}

export async function countSteps(where?: SQL): Promise<Record<Step, number>> {
  const is = conditions();
  const n = (step: Step) => sql<number>`count(*) filter (where ${is[step]})`.mapWith(Number);
  const [row] = await db()
    .select({ inquiry: n("inquiry"), client: n("client"), booked: n("booked"), unmarked: n("unmarked"), arrived: n("arrived"), visited: n("visited"), no_show: n("no_show") })
    .from(patients)
    .leftJoin(insights, eq(insights.patientId, patients.id))
    .where(where);
  return row;
}

type Card = { patient: Patient; insight: { treatments: string[]; interest: Interest | null } | null; preview: string | null; visit: Appointment | null };

export async function loadStep(step: Step, limit: number, offset = 0, where?: SQL): Promise<Card[]> {
  const rows = await db()
    .select({
      patient: patients,
      insight: { treatments: insights.treatments, interest: insights.interest },
      preview: sql<string | null>`(select left(m.body, 110) from messages m where m.patient_id = patients.id and m.direction = 'in' order by m.sent_at desc, m.id desc limit 1)`,
    })
    .from(patients)
    .leftJoin(insights, eq(insights.patientId, patients.id))
    .where(and(conditions()[step], where))
    .orderBy(...order(step), desc(patients.id))
    .limit(limit)
    .offset(offset);
  if (step === "inquiry" || step === "client" || !rows.length) return rows.map((row) => ({ ...row, visit: null }));

  const status = step === "booked" || step === "unmarked" ? "scheduled" : step;
  const visits = await db()
    .select()
    .from(appointments)
    .where(and(inArray(appointments.patientId, rows.map((row) => row.patient.id)), eq(appointments.status, status), step === "booked" ? sql`${appointments.startsAt} >= ${todayStart()}` : undefined))
    .orderBy(step === "booked" ? asc(appointments.startsAt) : desc(appointments.startsAt));
  return rows.map((row) => ({ ...row, visit: visits.find((visit) => visit.patientId === row.patient.id) ?? null }));
}

/** "Today, 3:00 pm" is quicker to read than a date. */
function when(date: Date) {
  const day = clinicDay(date);
  const today = clinicDay();
  const name = day === today ? "Today" : day === shiftDay(today, 1) ? "Tomorrow" : day === shiftDay(today, -1) ? "Yesterday" : formatDate(date);
  return `${name}, ${formatTime(date)}`;
}

function PatientCard({ step, patient, visit, insight, preview, chats }: Card & { step: Step; chats: boolean }) {
  const treatment = visit?.treatment ?? patient.treatment;
  const early = step === "inquiry" || step === "client";
  return (
    <li className="flex flex-col gap-2.5 rounded-2xl border border-ink/10 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center gap-2.5">
        <Avatar name={patient.name} seed={patient.phone} size="size-10" />
        <div className="min-w-0 flex-1">
          <Link href={`/patients/${patient.id}`} className="block truncate text-sm font-semibold hover:text-brand-600 hover:underline">
            {patient.name ?? formatPhone(patient.phone)}
          </Link>
          <p className="truncate text-xs text-muted tabular-nums">{patient.name ? formatPhone(patient.phone) : sourceLabels[patient.source]}</p>
        </div>
        {chats && patient.lastMessageAt && (
          <Link href={`/inbox?chat=${patient.id}`} title="Open chat" aria-label={`Open chat with ${patient.name ?? formatPhone(patient.phone)}`} className="grid size-9 shrink-0 place-items-center rounded-full text-brand-700 hover:bg-brand-50">
            <MessagesSquare size={17} />
          </Link>
        )}
      </div>
      <div className="text-sm">
        <p className="font-semibold tabular-nums">{when(visit?.startsAt ?? patient.lastMessageAt ?? patient.createdAt)}</p>
        {treatment && <p>{treatment}{visit?.sessionNo && `, session ${visit.sessionNo}`}</p>}
        {chats && early && preview && <p className="mt-0.5 line-clamp-2 break-words text-muted">&ldquo;{preview}&rdquo;</p>}
      </div>
      <p className="flex flex-wrap gap-1.5 text-xs font-medium empty:hidden">
        {insight && <InquiryBadge {...insight} />}
        {visit?.walkIn && <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-violet-800">Walk-in</span>}
        {visit && <CallBadge visit={visit} />}
        <TravelBadge city={patient.city} />
        {chats && patient.needsFollowUp && <Link href={`/inbox?chat=${patient.id}`} className="rounded-full bg-gold px-2.5 py-0.5 text-ink hover:underline">Waiting for reply</Link>}
      </p>
      <div className="mt-auto flex flex-wrap gap-1.5 empty:hidden">
        {visit?.status === "scheduled" && (
          <>
            <StatusButton id={visit.id} status={step === "unmarked" ? "visited" : "arrived"} label={step === "unmarked" ? "Came" : "Arrived"} />
            <StatusButton id={visit.id} status="no_show" label="No-show" />
          </>
        )}
        {visit?.status === "arrived" && <StatusButton id={visit.id} status="visited" label="Visit done" />}
        {(early || step === "no_show") && (
          <>
            <Link href={`/patients/${patient.id}?tab=book`} className="btn btn-sm">Book</Link>
            <QuickForm action={markArrived} done="Marked as at the clinic">
              <input type="hidden" name="id" value={patient.id} />
              <button className="btn btn-sm">Arrived</button>
            </QuickForm>
          </>
        )}
      </div>
    </li>
  );
}

/** One step with its clients: a few in the overview, or a whole page of them. */
export function StepSection({ step, chats, cards, total, href, children }: { step: Step; chats: boolean; cards: Card[]; total: number; href?: string; children?: React.ReactNode }) {
  const { label, hint, tone } = STEPS[step];
  return (
    <section aria-label={label} className={`card tone-soft flex animate-reveal flex-col overflow-hidden ${tone}`}>
      <div className="tone-solid flex min-h-14 items-center gap-3 px-4 py-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">{label}</h2>
          <p className="truncate text-xs opacity-90">{hint}</p>
        </div>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-ink tabular-nums">{total.toLocaleString("en")}</span>
      </div>
      {cards.length === 0 ? (
        <Empty>No clients</Empty>
      ) : (
        <ul className={`grid gap-2.5 p-3 ${href ? "" : "sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"}`}>
          {cards.map((card) => <PatientCard key={card.patient.id} step={step} chats={chats} {...card} />)}
        </ul>
      )}
      {href && total > cards.length && (
        <Link href={href} className="mt-auto border-t border-line px-4 py-3 text-sm font-semibold text-brand-700 hover:underline">View all {total.toLocaleString("en")}</Link>
      )}
      {children}
    </section>
  );
}
