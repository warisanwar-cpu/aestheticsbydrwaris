import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppointmentList } from "@/components/appointment-list";
import { BulkBar } from "@/components/bulk-bar";
import { MonthCalendar, monthRange } from "@/components/month-calendar";
import { PageHeader, Section, Tabs } from "@/components/ui";
import { appointments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { listAppointments, toCall } from "@/lib/queries";
import { clinicDay, dayRange, formatDate, isDay, shiftDay } from "@/lib/time";

export const metadata: Metadata = { title: "Appointments" };

export default async function AppointmentsPage({ searchParams }: PageProps<"/appointments">) {
  await requireUser();
  const params = await searchParams;
  const view = params.view === "calls" || params.view === "month" || params.view === "upcoming" || params.view === "unmarked" ? params.view : "day";
  const today = clinicDay();
  const day = isDay(params.day) ? params.day : today;
  const range = dayRange(view === "day" ? day : today);
  const month = typeof params.month === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : today.slice(0, 7);
  const shown = monthRange(month);
  const scheduled = eq(appointments.status, "scheduled");

  const rows =
    view === "day"
      ? await listAppointments(and(gte(appointments.startsAt, range.start), lt(appointments.startsAt, range.end)))
      : view === "month"
        ? await listAppointments(and(gte(appointments.startsAt, shown.start), lt(appointments.startsAt, shown.end)), "asc", 2000)
        : view === "calls"
          ? await listAppointments(toCall())
          : view === "upcoming"
            ? await listAppointments(and(scheduled, gte(appointments.startsAt, range.end)))
            : await listAppointments(and(inArray(appointments.status, ["scheduled", "arrived"]), lt(appointments.startsAt, range.start)), "desc");

  const monthTitle = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01`));
  const title = { day: formatDate(range.start), month: monthTitle, calls: "Call to confirm", upcoming: "After today", unmarked: "Past visits to update" }[view];

  return (
    <>
      <PageHeader title="Appointments">
        <Tabs
          items={[
            { href: "/appointments", label: "By day", active: view === "day" },
            { href: "/appointments?view=month", label: "Month", active: view === "month" },
            { href: "/appointments?view=calls", label: "To call", active: view === "calls" },
            { href: "/appointments?view=upcoming", label: "Upcoming", active: view === "upcoming" },
            { href: "/appointments?view=unmarked", label: "Not marked", active: view === "unmarked" },
          ]}
        />
      </PageHeader>
      {view === "day" && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <Link className="btn" href={`/appointments?day=${shiftDay(day, -1)}`}>Previous</Link>
          <Link className="btn" href="/appointments">Today</Link>
          <Link className="btn" href={`/appointments?day=${shiftDay(day, 1)}`}>Next</Link>
          <form className="flex gap-2">
            <input key={day} className="input w-auto" type="date" name="day" defaultValue={day} aria-label="Go to date" />
            <button className="btn">Go</button>
          </form>
        </div>
      )}
      {view === "month" && (
        <div className="mb-5 flex flex-wrap gap-2">
          <Link className="btn" href={`/appointments?view=month&month=${shiftDay(`${month}-01`, -1).slice(0, 7)}`}>Previous</Link>
          <Link className="btn" href="/appointments?view=month">This month</Link>
          <Link className="btn" href={`/appointments?view=month&month=${shiftDay(`${month}-28`, 4).slice(0, 7)}`}>Next</Link>
        </div>
      )}
      <Section title={title} icon={CalendarDays} tone="blue">
        {view === "calls" && rows.length > 0 && (
          <p className="border-b border-line px-4 py-3 text-sm text-muted">
            If a patient cancels or wants another time, change the booking in Google Calendar too, so that the WhatsApp assistant offers the right slots.
          </p>
        )}
        {view === "unmarked" && rows.length > 0 && <BulkBar key={rows.length} />}
        {view === "month" ? (
          <MonthCalendar month={month} rows={rows} />
        ) : (
          <AppointmentList rows={rows} showDate={view !== "day"} selectable={view === "unmarked"} calling={view === "calls"} empty={view === "calls" ? "Every coming booking is confirmed." : "No appointments here."} />
        )}
      </Section>
    </>
  );
}
