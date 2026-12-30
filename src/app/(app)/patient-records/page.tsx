import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { CalendarClock, HeartPulse, Printer, UserCheck, UserPlus, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { InquiryBadge } from "@/components/inquiry";
import { Pages } from "@/components/pages";
import { pipelineSearch } from "@/components/pipeline";
import { Empty, PageHeader, Section, StageBadge, stageTone, StatTile, TravelBadge } from "@/components/ui";
import { db } from "@/db";
import { insights, patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { pkr } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { kind } from "@/lib/queries";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Patients" };
const PAGE_SIZE = 12;

// Table names are written out: Drizzle would shorten them inside these subqueries.
const next = sql<Date | null>`(select min(a.starts_at) from appointments a where a.patient_id = patients.id and a.status = 'scheduled' and a.starts_at >= now())`;
const last = sql<Date | null>`(select max(a.starts_at) from appointments a where a.patient_id = patients.id and a.status in ('arrived', 'visited'))`;
const visits = sql<number>`(select count(*) from appointments a where a.patient_id = patients.id and a.status in ('arrived', 'visited'))`;
const plans = sql<string | null>`(select string_agg(pr.name, ', ' order by pr.id) from procedures pr where pr.patient_id = patients.id and pr.status = 'active')`;
const due = sql<number>`coalesce((
  select sum(greatest(pr.price - coalesce((select sum(p.amount) from payments p where p.procedure_id = pr.id), 0), 0))
  from procedures pr where pr.patient_id = patients.id and pr.price is not null and pr.status <> 'stopped'), 0)`;

export default async function PatientRecordsPage({ searchParams }: PageProps<"/patient-records">) {
  await requireUser();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const page = Math.min(100_000, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const views = {
    all: { label: "All patients", where: undefined as SQL | undefined, icon: HeartPulse, tone: "green" },
    coming: { label: "Appointment coming", where: sql`${next} is not null`, icon: CalendarClock, tone: "blue" },
    came: { label: "Came to the clinic", where: sql`${visits} > 0`, icon: UserCheck, tone: "violet" },
    due: { label: "Balance due", where: sql`${due} > 0`, icon: Wallet, tone: "orange" },
  } as const;
  const keys = Object.keys(views) as (keyof typeof views)[];
  const view = keys.find((key) => key === params.view) ?? "all";

  const where = and(sql`${kind} = 'patient'`, views[view].where, pipelineSearch(q));
  const n = (condition: SQL | undefined) => sql<number>`count(*) filter (where ${kind} = 'patient' and ${condition ?? sql`true`})`.mapWith(Number);
  const [rows, [counts]] = await Promise.all([
    db()
      .select({
        patient: patients,
        treatments: insights.treatments,
        interest: insights.interest,
        next: next.mapWith(patients.createdAt),
        last: last.mapWith(patients.createdAt),
        visits: visits.mapWith(Number),
        plans,
        due: due.mapWith(Number),
      })
      .from(patients)
      .leftJoin(insights, eq(insights.patientId, patients.id))
      .where(where)
      // Next appointment first, then the latest visit.
      .orderBy(sql`${next} asc nulls last`, sql`${last} desc nulls last`, desc(patients.id))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db()
      .select({ all: n(undefined), coming: n(views.coming.where), came: n(views.came.where), due: n(views.due.where), shown: n(where) })
      .from(patients)
      .leftJoin(insights, eq(insights.patientId, patients.id)),
  ]);
  const link = (nextPage: number) => {
    const search = new URLSearchParams({ view });
    if (q) search.set("q", q);
    if (nextPage > 1) search.set("page", String(nextPage));
    return `/patient-records?${search}`;
  };
  const date = (value: Date | null) => (value ? <><strong className="block tabular-nums">{formatDate(value)}</strong><span className="text-xs text-muted">{formatTime(value)}</span></> : "-");

  return (
    <>
      <PageHeader title="Patients">
        <Link href="/patients/new?walkIn=1" className="btn-primary"><UserPlus size={16} /> Add walk-in</Link>
      </PageHeader>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {keys.map((key) => <StatTile key={key} label={views[key].label} value={counts[key]} icon={views[key].icon} tone={views[key].tone} href={`/patient-records?view=${key}`} />)}
      </div>
      <Section title={views[view].label} icon={HeartPulse} tone="green" aside={<strong className="tabular-nums">{counts.shown.toLocaleString("en")}</strong>}>
        <form className="flex gap-2 border-b border-line p-3">
          <input type="hidden" name="view" value={view} />
          <input key={q} className="input" type="search" name="q" defaultValue={q} placeholder="Search name, phone or treatment" aria-label="Search patients" />
          <button className="btn">Search</button>
        </form>
        {rows.length === 0 ? (
          <Empty>No patients here. Clients appear once they have an appointment.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="tone-thead">
                <tr>{["Patient", "About", "Treatment", "Next appointment", "Last visit", "Visits", "Balance due", "Status", ""].map((name) => <th key={name} className="px-4 py-3 font-medium whitespace-nowrap">{name}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ patient, ...row }) => (
                  <tr key={patient.id} className={`tone-row ${stageTone[patient.stage]}`}>
                    <td className="px-4 py-2.5">
                      <Link href={`/patients/${patient.id}`} className="flex items-center gap-2.5 font-semibold hover:text-brand-600">
                        <Avatar name={patient.name} seed={patient.phone} size="size-9" />
                        <span>{patient.name ?? "No name yet"}<span className="block text-xs font-normal whitespace-nowrap text-muted tabular-nums">{formatPhone(patient.phone)}</span></span>
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">
                      {[patient.gender, patient.age && `${patient.age} years`, patient.city].filter(Boolean).join(", ") || "-"}
                      {patient.concern && <span className="block text-xs text-muted">{patient.concern}</span>}
                    </td>
                    <td className="px-4 py-2.5"><span className="mb-1 block">{row.plans ?? patient.treatment ?? "-"}</span><InquiryBadge treatments={row.treatments} /></td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{date(row.next)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{date(row.last)}</td>
                    <td className="px-4 py-2.5 tabular-nums">{row.visits}</td>
                    <td className={`px-4 py-2.5 whitespace-nowrap tabular-nums ${row.due ? "font-bold text-red-700" : ""}`}>{row.due ? pkr(row.due) : "-"}</td>
                    <td className="px-4 py-2.5"><span className="flex flex-wrap gap-1.5"><StageBadge stage={patient.stage} /><TravelBadge city={patient.city} /></span></td>
                    <td className="px-4 py-2.5">
                      <span className="flex justify-end gap-1.5">
                        <Link href={`/patients/${patient.id}`} className="btn btn-sm">Open</Link>
                        <Link href={`/patients/${patient.id}?tab=prescriptions`} className="btn btn-sm">Prescriptions</Link>
                        <Link href={`/patients/${patient.id}/print`} className="btn btn-sm" title="PDF or CSV" aria-label={`PDF or CSV of ${patient.name ?? formatPhone(patient.phone)}`}><Printer size={14} /></Link>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pages page={page} size={PAGE_SIZE} total={counts.shown} link={link} />
      </Section>
    </>
  );
}
