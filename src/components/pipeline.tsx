import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { markArrived } from "@/app/(app)/actions";
import { db } from "@/db";
import { appointments, patients, type Appointment, type AppointmentStatus, type Patient, type Stage } from "@/db/schema";
import { formatPhone } from "@/lib/phone";
import { clinicDay, dayRange, formatDate, formatTime } from "@/lib/time";
import { StatusButton } from "./appointment-list";
import { sourceLabels, stageLabels } from "./ui";

const PER_COLUMN = 15;
type Card = { patient: Patient; visit: Appointment | null };

const columns: { stage: Stage; status: AppointmentStatus | null; bar: string }[] = [
  { stage: "lead", status: null, bar: "bg-brand-500" },
  { stage: "booked", status: "scheduled", bar: "bg-blue-500" },
  { stage: "arrived", status: "arrived", bar: "bg-violet-500" },
  { stage: "visited", status: "visited", bar: "bg-green-600" },
  { stage: "no_show", status: "no_show", bar: "bg-amber-500" },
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
    <li className="rounded-lg border border-stone-200 bg-white p-3">
      <Link href={`/patients/${patient.id}`} className="block font-semibold break-words hover:text-brand-600 hover:underline">
        {patient.name ?? formatPhone(patient.phone)}
      </Link>
      {patient.name && <p className="text-sm text-stone-600 tabular-nums">{formatPhone(patient.phone)}</p>}
      {(visit?.treatment ?? patient.treatment) && <p className="mt-1 text-sm">{visit?.treatment ?? patient.treatment}</p>}
      <p className="mt-1 text-xs text-stone-600">
        {visit
          ? `${formatDate(visit.startsAt)}, ${formatTime(visit.startsAt)}`
          : `Since ${formatDate(patient.createdAt)}`}
      </p>
      <p className="mt-2 flex flex-wrap gap-1.5 text-xs font-medium">
        <span className={`rounded-full px-2 py-0.5 ${walkIn ? "bg-violet-100 text-violet-800" : "bg-stone-100 text-stone-700"}`}>
          {walkIn ? "Walk-in" : sourceLabels[patient.source]}
        </span>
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
            <Link href={`/patients/${patient.id}#book`} className="btn px-2.5 py-1 text-xs">Book</Link>
            <form action={markArrived}>
              <input type="hidden" name="id" value={patient.id} />
              <button className="btn px-2.5 py-1 text-xs">Arrived</button>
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
    <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      <div className="grid min-w-[70rem] grid-cols-5 items-start gap-3">
        {columns.map(({ stage, bar }, i) => {
          const total = counts.find((row) => row.stage === stage)?.n ?? 0;
          return (
            <section key={stage} aria-label={stageLabels[stage]} className="rounded-xl bg-stone-100 p-2">
              <div className="flex items-center gap-2 px-1 pt-1 pb-3">
                <span className={`size-2.5 rounded-full ${bar}`} />
                <h3 className="flex-1 font-semibold">{stageLabels[stage]}</h3>
                <span className="text-sm font-medium text-stone-600 tabular-nums">{total}</span>
              </div>
              {cards[i].length === 0 && <p className="px-1 pb-3 text-sm text-stone-600">No patients</p>}
              <ul className="max-h-[36rem] space-y-2 overflow-y-auto">
                {cards[i].map((card) => <PatientCard key={card.patient.id} {...card} />)}
              </ul>
              {total > cards[i].length && (
                <Link href={`/patients?stage=${stage}`} className="block px-1 pt-3 pb-1 text-sm font-medium text-brand-600 hover:underline">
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
