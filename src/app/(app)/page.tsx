import { and, count, desc, eq, gte, lt } from "drizzle-orm";
import Link from "next/link";
import { AppointmentList } from "@/components/appointment-list";
import { Empty, PageHeader, Section, StageBadge } from "@/components/ui";
import { db } from "@/db";
import { appointments, patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { listAppointments } from "@/lib/queries";
import { clinicDay, dayRange, formatDate, formatDateTime } from "@/lib/time";
import { markFollowedUp } from "./actions";

export default async function Dashboard() {
  await requireUser();
  const day = clinicDay();
  const today = dayRange(day);
  const monthStart = dayRange(`${day.slice(0, 8)}01`).start;

  const [todayRows, followUps, recent, [followUpCount], [leadsToday], [upcoming], [visits], [unmarked]] =
    await Promise.all([
      listAppointments(and(gte(appointments.startsAt, today.start), lt(appointments.startsAt, today.end))),
      db().select().from(patients).where(eq(patients.needsFollowUp, true)).orderBy(desc(patients.lastMessageAt)).limit(8),
      db().select().from(patients).orderBy(desc(patients.createdAt)).limit(8),
      db().select({ n: count() }).from(patients).where(eq(patients.needsFollowUp, true)),
      db().select({ n: count() }).from(patients).where(gte(patients.createdAt, today.start)),
      db().select({ n: count() }).from(appointments).where(and(eq(appointments.status, "scheduled"), gte(appointments.startsAt, today.end))),
      db().select({ n: count() }).from(appointments).where(and(eq(appointments.status, "visited"), gte(appointments.startsAt, monthStart))),
      db().select({ n: count() }).from(appointments).where(and(eq(appointments.status, "scheduled"), lt(appointments.startsAt, today.start))),
    ]);

  const stats = [
    { label: "Visits today", value: todayRows.filter((row) => row.status !== "cancelled").length, href: "/appointments" },
    { label: "Upcoming visits", value: upcoming.n, href: "/appointments?view=upcoming" },
    { label: "New patients today", value: leadsToday.n, href: "/patients" },
    { label: "Visited this month", value: visits.n, href: "/patients?stage=visited" },
  ];

  return (
    <>
      <PageHeader title="Dashboard">
        <p className="text-sm text-stone-600">{formatDate(new Date())}</p>
      </PageHeader>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <Link key={stat.label} href={stat.href} className="card p-4 hover:border-brand-500">
            <p className="text-sm text-stone-600">{stat.label}</p>
            <p className="mt-1 text-3xl font-semibold">{stat.value}</p>
          </Link>
        ))}
      </div>

      {unmarked.n > 0 && (
        <p className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {unmarked.n} past {unmarked.n === 1 ? "appointment is" : "appointments are"} not marked as visited or no-show.{" "}
          <Link href="/appointments?view=unmarked" className="font-semibold underline">Update now</Link>
        </p>
      )}

      <div className="space-y-6">
        <Section title="Today's visits">
          <AppointmentList rows={todayRows} empty="No visits booked for today." />
        </Section>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Section
            title={`Waiting for a reply (${followUpCount.n})`}
            aside={<Link href="/patients?stage=followup" className="text-sm font-medium text-brand-600 hover:underline">View all</Link>}
          >
            {followUps.length === 0 && <Empty>Nobody is waiting for your team.</Empty>}
            <ul className="divide-y divide-stone-200">
              {followUps.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/patients/${p.id}`} className="font-medium hover:text-brand-600 hover:underline">
                      {p.name ?? formatPhone(p.phone)}
                    </Link>
                    <p className="text-sm text-stone-600">
                      {formatPhone(p.phone)}
                      {p.lastMessageAt && ` · ${formatDateTime(p.lastMessageAt)}`}
                    </p>
                  </div>
                  <form action={markFollowedUp}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="btn px-2.5 py-1 text-xs">Done</button>
                  </form>
                </li>
              ))}
            </ul>
          </Section>

          <Section
            title="Newest patients"
            aside={<Link href="/patients" className="text-sm font-medium text-brand-600 hover:underline">View all</Link>}
          >
            {recent.length === 0 && <Empty>WhatsApp leads will appear here.</Empty>}
            <ul className="divide-y divide-stone-200">
              {recent.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/patients/${p.id}`} className="font-medium hover:text-brand-600 hover:underline">
                      {p.name ?? formatPhone(p.phone)}
                    </Link>
                    <p className="text-sm text-stone-600">{formatDateTime(p.createdAt)}</p>
                  </div>
                  <StageBadge stage={p.stage} />
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </>
  );
}
