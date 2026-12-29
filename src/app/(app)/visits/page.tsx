import { and, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { CalendarCheck, CalendarDays, CalendarRange, ClipboardList, UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Pages } from "@/components/pages";
import { cameAt, listVisits, VisitTable } from "@/components/patient-log";
import { PageHeader, Section, StatTile } from "@/components/ui";
import { db } from "@/db";
import { appointments, patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { clinicDay, dayRange, shiftDay } from "@/lib/time";

export const metadata: Metadata = { title: "Visits" };
const PAGE_SIZE = 12;

export default async function VisitsPage({ searchParams }: PageProps<"/visits">) {
  await requireUser();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const page = Math.min(100_000, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const today = clinicDay();
  const since = (day: string) => sql`${cameAt} >= ${dayRange(day).start.toISOString()}::timestamptz`;
  const periods = {
    today: { label: "Today", where: since(today), icon: CalendarDays, tone: "orange" },
    week: { label: "Last 7 days", where: since(shiftDay(today, -6)), icon: CalendarCheck, tone: "blue" },
    month: { label: "Last 30 days", where: since(shiftDay(today, -29)), icon: CalendarRange, tone: "violet" },
    all: { label: "All visits", where: undefined as SQL | undefined, icon: Users, tone: "green" },
  } as const;
  const period = (Object.keys(periods) as (keyof typeof periods)[]).find((key) => key === params.period) ?? "all";

  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const where = and(
    periods[period].where,
    q
      ? or(
          ilike(appointments.bookedName, like),
          ilike(appointments.treatment, like),
          ilike(appointments.treatmentDone, like),
          ilike(appointments.doctor, like),
          digits.length >= 3 ? ilike(patients.phone, `%${digits}%`) : undefined,
        )
      : undefined,
  );
  const n = (condition: SQL | undefined) => sql<number>`count(*) filter (where ${condition ?? sql`true`})`.mapWith(Number);
  const [rows, [counts]] = await Promise.all([
    listVisits(where, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    db()
      .select({ today: n(periods.today.where), week: n(periods.week.where), month: n(periods.month.where), all: n(undefined), shown: n(where) })
      .from(appointments)
      .leftJoin(patients, eq(patients.id, appointments.patientId))
      .where(inArray(appointments.status, ["arrived", "visited"])),
  ]);
  const link = (next: number) => {
    const search = new URLSearchParams({ period });
    if (q) search.set("q", q);
    if (next > 1) search.set("page", String(next));
    return `/visits?${search}`;
  };

  return (
    <>
      <PageHeader title="Visits">
        <Link href="/patients/new?walkIn=1" className="btn-primary"><UserPlus size={16} /> Add walk-in</Link>
      </PageHeader>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(Object.keys(periods) as (keyof typeof periods)[]).map((key) => (
          <StatTile key={key} label={periods[key].label} value={counts[key]} icon={periods[key].icon} tone={periods[key].tone} href={`/visits?period=${key}`} />
        ))}
      </div>
      <Section title={`Patients who came: ${periods[period].label.toLowerCase()}`} icon={ClipboardList} tone="green" aside={<strong className="tabular-nums">{counts.shown.toLocaleString("en")}</strong>}>
        <form className="flex gap-2 border-b border-line p-3">
          <input type="hidden" name="period" value={period} />
          <input key={q} className="input" type="search" name="q" defaultValue={q} placeholder="Search name, phone, treatment or doctor" aria-label="Search visits" />
          <button className="btn">Search</button>
        </form>
        <VisitTable rows={rows} empty="No visits here." />
        <Pages page={page} size={PAGE_SIZE} total={counts.shown} link={link} />
      </Section>
    </>
  );
}
