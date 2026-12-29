import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppointmentList } from "@/components/appointment-list";
import { PageHeader, Section, Tabs } from "@/components/ui";
import { appointments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { listAppointments } from "@/lib/queries";
import { clinicDay, dayRange, formatDate, isDay, shiftDay } from "@/lib/time";

export const metadata: Metadata = { title: "Appointments" };

export default async function AppointmentsPage({ searchParams }: PageProps<"/appointments">) {
  await requireUser();
  const params = await searchParams;
  const view = params.view === "upcoming" || params.view === "unmarked" ? params.view : "day";
  const today = clinicDay();
  const day = isDay(params.day) ? params.day : today;
  const range = dayRange(view === "day" ? day : today);
  const scheduled = eq(appointments.status, "scheduled");

  const rows =
    view === "day"
      ? await listAppointments(and(gte(appointments.startsAt, range.start), lt(appointments.startsAt, range.end)))
      : view === "upcoming"
        ? await listAppointments(and(scheduled, gte(appointments.startsAt, range.end)))
        : await listAppointments(and(inArray(appointments.status, ["scheduled", "arrived"]), lt(appointments.startsAt, range.start)), "desc");

  const title = { day: formatDate(range.start), upcoming: "After today", unmarked: "Past visits to update" }[view];

  return (
    <>
      <PageHeader title="Appointments">
        <Tabs
          items={[
            { href: "/appointments", label: "By day", active: view === "day" },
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
      <Section title={title} icon={CalendarDays} tone="blue">
        <AppointmentList rows={rows} showDate={view !== "day"} empty="No appointments here." />
      </Section>
    </>
  );
}
