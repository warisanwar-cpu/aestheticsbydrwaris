import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { markArrived } from "@/app/(app)/actions";
import { db } from "@/db";
import { appointments, insights, patients, type Appointment, type AppointmentStatus, type Patient, type Stage } from "@/db/schema";
import type { Interest } from "@/lib/ai-labels";
import { formatPhone } from "@/lib/phone";
import { clinicDay, dayRange, formatDate, formatTime } from "@/lib/time";
import { StatusButton } from "./appointment-list";
import { Avatar } from "./avatar";
import { InquiryBadge } from "./inquiry";
import { CallBadge, sourceLabels, stageLabels, stageTone } from "./ui";

type Card = { patient: Patient; visit: Appointment | null; insight: { treatments: string[]; interest: Interest | null } | null };
const insight = { treatments: insights.treatments, interest: insights.interest };

const columns: { stage: Stage; status: AppointmentStatus | null }[] = [
  { stage: "lead", status: null },
  { stage: "booked", status: "scheduled" },
  { stage: "arrived", status: "arrived" },
  { stage: "visited", status: "visited" },
  { stage: "no_show", status: "no_show" },
];

async function loadCards(stage: Stage, status: AppointmentStatus | null, max: number): Promise<Card[]> {
  if (!status) {
    const rows = await db()
      .select({ patient: patients, insight })
      .from(patients)
      .leftJoin(insights, eq(insights.patientId, patients.id))
      .where(eq(patients.stage, stage))
      .orderBy(desc(sql`coalesce(${patients.lastMessageAt}, ${patients.createdAt})`))
      .limit(max);
    return rows.map((row) => ({ ...row, visit: null }));
  }
  const todayStart = dayRange(clinicDay()).start.toISOString();
  const rows = await db()
    .select({ patient: patients, visit: appointments, insight })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .leftJoin(insights, eq(insights.patientId, patients.id))
    .where(and(eq(patients.stage, stage), eq(appointments.status, status)))
    .orderBy(
      // Bookings: next one first, forgotten past ones last. Others: latest first.
      ...(status === "scheduled"
        ? [sql`${appointments.startsAt} < ${todayStart}::timestamptz`, asc(appointments.startsAt)]
        : [desc(appointments.startsAt)]),
    )
    .limit(max * 3);
  const seen = new Set<number>();
  return rows
    .filter(({ patient }) => !seen.has(patient.id) && seen.add(patient.id))
    .slice(0, max);
}

function PatientCard({ patient, visit, insight }: Card) {
  const walkIn = visit ? visit.walkIn : patient.source === "walk_in";
  return (
    <li className="rounded-2xl border border-l-4 border-ink/10 border-l-(--tone) bg-white p-3 shadow-sm transition hover:shadow-md">
      <div className="flex items-center gap-2.5">
        <Avatar name={patient.name} seed={patient.phone} size="size-9" />
        <div className="min-w-0">
          <Link href={`/patients/${patient.id}`} className="block text-sm font-semibold break-words hover:text-brand-600 hover:underline">
            {patient.name ?? formatPhone(patient.phone)}
          </Link>
          {patient.name && <p className="text-xs text-muted tabular-nums">{formatPhone(patient.phone)}</p>}
        </div>
      </div>
      {(visit?.treatment ?? patient.treatment) && <p className="mt-2 text-sm">{visit?.treatment ?? patient.treatment}{visit?.sessionNo && `, session ${visit.sessionNo}`}</p>}
      <p className="mt-1 text-xs text-muted">
        {visit
          ? `${formatDate(visit.startsAt)}, ${formatTime(visit.startsAt)}`
          : `Since ${formatDate(patient.createdAt)}`}
      </p>
      <p className="mt-2 flex flex-wrap gap-1.5 text-xs font-medium">
        <span className={`rounded-full px-2 py-0.5 ${walkIn ? "bg-violet-100 text-violet-800" : "bg-ink/8 text-ink"}`}>
          {walkIn ? "Walk-in" : sourceLabels[patient.source]}
        </span>
        {insight && <InquiryBadge {...insight} />}
        {visit && <CallBadge visit={visit} />}
        {patient.needsFollowUp && (
          <Link href={`/inbox?chat=${patient.id}`} className="rounded-full bg-brand-100 px-2 py-0.5 text-brand-700 hover:underline">
            Waiting for reply
          </Link>
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5 empty:hidden">
        {visit?.status === "scheduled" && (
          <>
            <StatusButton id={visit.id} status="arrived" label="Arrived" />
            <StatusButton id={visit.id} status="no_show" label="No-show" />
          </>
        )}
        {visit?.status === "arrived" && <StatusButton id={visit.id} status="visited" label="Visit done" />}
        {(patient.stage === "lead" || patient.stage === "no_show") && (
          <>
            <Link href={`/patients/${patient.id}#book`} className="btn btn-sm">Book</Link>
            <form action={markArrived}>
              <input type="hidden" name="id" value={patient.id} />
              <button className="btn btn-sm">Arrived</button>
            </form>
          </>
        )}
      </div>
    </li>
  );
}

export async function Pipeline({ fullPage = false }: { fullPage?: boolean }) {
  const [counts, ...cards] = await Promise.all([
    db().select({ stage: patients.stage, n: count() }).from(patients).groupBy(patients.stage),
    ...columns.map(({ stage, status }) => loadCards(stage, status, fullPage ? 40 : 15)),
  ]);
  return (
    <div className="-mx-3 overflow-x-auto px-3 pb-4 sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6">
      <div className="grid min-w-[66rem] grid-cols-5 items-start gap-3">
        {columns.map(({ stage }, i) => {
          const total = counts.find((row) => row.stage === stage)?.n ?? 0;
          return (
            <section key={stage} aria-label={stageLabels[stage]} className={`card tone-soft animate-reveal overflow-hidden ${stageTone[stage]}`}>
              <div className="tone-solid flex min-h-13 items-center gap-2 px-4">
                <h3 className="flex-1 font-bold">{stageLabels[stage]}</h3>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-ink tabular-nums">{total}</span>
              </div>
              {cards[i].length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">No clients</p>}
              <ul className={`space-y-2.5 overflow-y-auto p-3 empty:hidden ${fullPage ? "max-h-[calc(100dvh-16rem)] min-h-80" : "max-h-[36rem]"}`}>
                {cards[i].map((card) => <PatientCard key={card.patient.id} {...card} />)}
              </ul>
              {total > cards[i].length && (
                <Link href={`/patients?stage=${stage}`} className="block border-t border-line px-4 py-3 text-sm font-medium text-brand-600 hover:underline">
                  View all {total}
                </Link>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
