import { CalendarDays, CircleCheck, MessagesSquare, UserPlus } from "lucide-react";
import { and, count, eq, gte, inArray, lt } from "drizzle-orm";
import Link from "next/link";
import { ClinicCharts, StaffCharts } from "@/components/dashboard-charts";
import { StatTile } from "@/components/ui";
import { db } from "@/db";
import { appointments, patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { syncIsStale } from "@/lib/google-sync";
import { listAppointments, toCall } from "@/lib/queries";
import { countHotLeads } from "@/lib/reports";
import { countPendingRequests } from "@/lib/chat-access";
import { readsChats, seesReports } from "@/lib/roles";
import { clinicDay, dayRange, formatDate, greeting } from "@/lib/time";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default async function Dashboard() {
  const user = await requireUser();
  const day = clinicDay();
  const today = dayRange(day);
  const monthStart = dayRange(`${day.slice(0, 8)}01`).start;

  const [todayRows, [newToday], [waiting], [visits], [unmarked], [callCount], hotLeads] = await Promise.all([
    listAppointments(and(gte(appointments.startsAt, today.start), lt(appointments.startsAt, today.end))),
    db().select({ n: count() }).from(patients).where(gte(patients.createdAt, today.start)),
    db().select({ n: count() }).from(patients).where(eq(patients.needsFollowUp, true)),
    db().select({ n: count() }).from(appointments).where(and(eq(appointments.status, "visited"), gte(appointments.startsAt, monthStart))),
    db().select({ n: count() }).from(appointments).where(and(inArray(appointments.status, ["scheduled", "arrived"]), lt(appointments.startsAt, today.start))),
    db().select({ n: count() }).from(appointments).where(toCall()),
    countHotLeads(),
  ]);

  const now = new Date();
  const chats = readsChats(user.role);
  const requests = chats ? await countPendingRequests() : 0;
  const stale = user.role === "admin" && (await syncIsStale());
  const visitsToday = todayRows.filter((row) => row.status !== "cancelled").length;
  const stats = [
    { label: "Visits today", value: visitsToday, href: "/appointments", icon: CalendarDays, tone: "blue" },
    { label: "New clients today", value: newToday.n, href: "/patients", icon: UserPlus, tone: "orange" },
    { label: "Waiting for a reply", value: waiting.n, href: chats ? "/inbox?filter=waiting" : undefined, icon: MessagesSquare, tone: "gold" },
    { label: "Visits done this month", value: visits.n, href: "/patients?stage=visited", icon: CircleCheck, tone: "green" },
  ] as const;

  return (
    <>
      <section className="dark-panel relative mb-5 animate-reveal overflow-hidden rounded-3xl p-6 sm:p-8">
        <div aria-hidden className="absolute -top-24 -right-16 size-72 rounded-full bg-[radial-gradient(circle,rgb(239_88_36/0.55),transparent_65%)]" />
        <div aria-hidden className="absolute right-40 -bottom-32 size-72 rounded-full bg-[radial-gradient(circle,rgb(243_167_59/0.35),transparent_65%)]" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gold">{formatDate(now)}</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight break-words sm:text-4xl">{greeting(now)}, {user.name}</h1>
            <p className="mt-2 text-white/85">
              {plural(visitsToday, "visit")} today, <Link href="/appointments?view=calls" className="font-semibold text-gold underline">{plural(callCount.n, "booking")} to confirm by phone</Link>, {plural(waiting.n, "client")} waiting for a reply.
              {hotLeads > 0 && ` ${plural(hotLeads, "interested client")} not booked yet.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {chats && <Link href="/inbox" className="btn"><MessagesSquare size={16} /> Open inbox</Link>}
            <Link href="/patients/new?walkIn=1" className="btn-primary"><UserPlus size={16} /> Add walk-in</Link>
          </div>
        </div>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <StatTile key={stat.label} {...stat} />
        ))}
      </div>

      {stale && (
        <p role="alert" className="mb-6 rounded-3xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
          New data from Google has stopped coming in, so recent chats or bookings may be missing.{" "}
          <Link href="/import" className="font-semibold underline">See what is wrong</Link>
        </p>
      )}

      {requests > 0 && (
        <p className="mb-6 rounded-3xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {plural(requests, "chat request")} from doctors {requests === 1 ? "is" : "are"} waiting for an answer.{" "}
          <Link href="/chat-requests" className="font-semibold underline">Answer now</Link>
        </p>
      )}

      {unmarked.n > 0 && (
        <p className="mb-6 rounded-3xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {unmarked.n} past {unmarked.n === 1 ? "appointment is" : "appointments are"} not marked as visited or no-show.{" "}
          <Link href="/appointments?view=unmarked" className="font-semibold underline">Update now</Link>
        </p>
      )}

      {seesReports(user.role) ? <ClinicCharts income={user.role === "admin"} /> : <StaffCharts today={todayRows.map((row) => row.status)} />}
    </>
  );
}
