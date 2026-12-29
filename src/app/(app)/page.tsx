import { and, count, eq, gte, inArray, lt } from "drizzle-orm";
import Link from "next/link";
import { AppointmentList } from "@/components/appointment-list";
import { Pipeline } from "@/components/pipeline";
import { PageHeader, Section } from "@/components/ui";
import { db } from "@/db";
import { appointments, patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { listAppointments } from "@/lib/queries";
import { clinicDay, dayRange, formatDate } from "@/lib/time";

export default async function Dashboard() {
  await requireUser();
  const day = clinicDay();
  const today = dayRange(day);
  const monthStart = dayRange(`${day.slice(0, 8)}01`).start;

  const [todayRows, [newToday], [waiting], [visits], [unmarked]] = await Promise.all([
    listAppointments(and(gte(appointments.startsAt, today.start), lt(appointments.startsAt, today.end))),
    db().select({ n: count() }).from(patients).where(gte(patients.createdAt, today.start)),
    db().select({ n: count() }).from(patients).where(eq(patients.needsFollowUp, true)),
    db().select({ n: count() }).from(appointments).where(and(eq(appointments.status, "visited"), gte(appointments.startsAt, monthStart))),
    db().select({ n: count() }).from(appointments).where(and(inArray(appointments.status, ["scheduled", "arrived"]), lt(appointments.startsAt, today.start))),
  ]);

  const stats = [
    { label: "Visits today", value: todayRows.filter((row) => row.status !== "cancelled").length, href: "/appointments" },
    { label: "New patients today", value: newToday.n, href: "/patients" },
    { label: "Waiting for a reply", value: waiting.n, href: "/inbox?filter=waiting" },
    { label: "Visits done this month", value: visits.n, href: "/patients?stage=visited" },
  ];

  return (
    <>
      <PageHeader title="Dashboard">
        <div className="flex items-center gap-3">
          <p className="text-sm text-stone-600">{formatDate(new Date())}</p>
          <Link href="/patients/new?walkIn=1" className="btn-primary">Add walk-in</Link>
        </div>
      </PageHeader>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <Link key={stat.label} href={stat.href} className="card p-4 hover:border-brand-500">
            <p className="text-sm text-stone-600">{stat.label}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{stat.value}</p>
          </Link>
        ))}
      </div>

      {unmarked.n > 0 && (
        <p className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {unmarked.n} past {unmarked.n === 1 ? "appointment is" : "appointments are"} not marked as visited or no-show.{" "}
          <Link href="/appointments?view=unmarked" className="font-semibold underline">Update now</Link>
        </p>
      )}

      <h2 className="mb-3 text-lg font-semibold">Patient pipeline</h2>
      <Pipeline />

      <div className="mt-6">
        <Section title="Today's visits">
          <AppointmentList rows={todayRows} empty="No visits booked for today." />
        </Section>
      </div>
    </>
  );
}
