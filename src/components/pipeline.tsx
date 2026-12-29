import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { markArrived } from "@/app/(app)/actions";
import { db } from "@/db";
import { appointments, patients, type Appointment, type AppointmentStatus, type Patient, type Stage } from "@/db/schema";
import { formatPhone } from "@/lib/phone";
import { clinicDay, dayRange, formatDate, formatTime } from "@/lib/time";
import { StatusButton } from "./appointment-list";
import { Avatar } from "./avatar";
import { CallBadge, sourceLabels, stageLabels } from "./ui";

const PER_COLUMN = 15;
type Card = { patient: Patient; visit: Appointment | null };

const columns: { stage: Stage; status: AppointmentStatus | null; tone: string }[] = [
  { stage: "lead", status: null, tone: "tone-orange" },
  { stage: "booked", status: "scheduled", tone: "tone-blue" },
  { stage: "arrived", status: "arrived", tone: "tone-violet" },
  { stage: "visited", status: "visited", tone: "tone-green" },
  { stage: "no_show", status: "no_show", tone: "tone-gold" },
];

async function loadCards(stage: Stage, status: AppointmentStatus | null): Promise<Card[]> {
  if (!status) {
    const rows = await db()
      .select()
      .from(patients)
      .where(eq(patients.stage, stage))
      .orderBy(desc(sql`coalesce(${patients.lastMessageAt}, ${patients.createdAt})`))
      .limit(PER_COLUMN);
    return rows.map((patient) => ({ patient, visit: null }));
  }
  const todayStart = dayRange(clinicDay()).start.toISOString();
  const rows = await db()
    .select({ patient: patients, visit: appointments })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .where(and(eq(patients.stage, stage), eq(appointments.status, status)))
    .orderBy(
      // Bookings: next one first, forgotten past ones last. Others: latest first.
      ...(status === "scheduled"
        ? [sql`${appointments.startsAt} < ${todayStart}::timestamptz`, asc(appointments.startsAt)]
        : [desc(appointments.startsAt)]),
    )
    .limit(PER_COLUMN * 3);
  const seen = new Set<number>();
  return rows
    .filter(({ patient }) => !seen.has(patient.id) && seen.add(patient.id))
    .slice(0, PER_COLUMN);
}

function PatientCard({ patient, visit }: Card) {
  const walkIn = visit ? visit.walkIn : patient.source === "walk_in";
  return (
    <li className="rounded-2xl border border-ink/10 bg-white p-3 shadow-sm transition hover:border-brand-500 hover:shadow-md">
      <div className="flex items-center gap-2.5">
        <Avatar name={patient.name} size="size-9" />
        <div className="min-w-0">
          <Link href={`/patients/${patient.id}`} className="block text-sm font-semibold break-words hover:text-brand-600 hover:underline">
            {patient.name ?? formatPhone(patient.phone)}
          </Link>
          {patient.name && <p className="text-xs text-muted tabular-nums">{formatPhone(patient.phone)}</p>}
        </div>
      </div>
      {(visit?.treatment ?? patient.treatment) && <p className="mt-2 text-sm">{visit?.treatment ?? patient.treatment}</p>}
      <p className="mt-1 text-xs text-muted">
        {visit
          ? `${formatDate(visit.startsAt)}, ${formatTime(visit.startsAt)}`
          : `Since ${formatDate(patient.createdAt)}`}
      </p>
      <p className="mt-2 flex flex-wrap gap-1.5 text-xs font-medium">
        <span className={`rounded-full px-2 py-0.5 ${walkIn ? "bg-violet-100 text-violet-800" : "bg-ink/8 text-ink"}`}>
          {walkIn ? "Walk-in" : sourceLabels[patient.source]}
        </span>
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

export async function Pipeline() {
  const [counts, ...cards] = await Promise.all([
    db().select({ stage: patients.stage, n: count() }).from(patients).groupBy(patients.stage),
    ...columns.map(({ stage, status }) => loadCards(stage, status)),
  ]);
  return (
    <div className="-mx-3 overflow-x-auto px-3 pb-4 sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6">
      <div className="grid min-w-[66rem] grid-cols-5 items-start gap-3">
        {columns.map(({ stage, tone }, i) => {
          const total = counts.find((row) => row.stage === stage)?.n ?? 0;
          return (
            <section key={stage} aria-label={stageLabels[stage]} className={`card animate-reveal ${tone}`}>
              <div className="tone-head flex min-h-12 items-center gap-2 rounded-t-[1.45rem] px-4">
                <span aria-hidden className="size-2.5 rounded-full bg-(--tone)" />
                <h3 className="flex-1 font-semibold">{stageLabels[stage]}</h3>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold tabular-nums">{total}</span>
              </div>
              {cards[i].length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">No patients</p>}
              <ul className="max-h-[36rem] space-y-2.5 overflow-y-auto p-3 empty:hidden">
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
