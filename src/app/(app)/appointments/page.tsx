import { and, eq, gte, ilike, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { CalendarCheck, CalendarClock, CalendarDays, CalendarX, ChevronLeft, ChevronRight, CircleHelp, ListChecks, PhoneCall } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppointmentList } from "@/components/appointment-list";
import { Avatar } from "@/components/avatar";
import { BulkBar } from "@/components/bulk-bar";
import { Pages } from "@/components/pages";
import { MonthCalendar, monthRange } from "@/components/month-calendar";
import { CallBadge, Empty, PageHeader, Section, StatusBadge, statusLabels, statusTone, Tabs, TravelBadge } from "@/components/ui";
import { db } from "@/db";
import { appointments, patients, type AppointmentStatus } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { pkr } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { listAppointments, toCall } from "@/lib/queries";
import { clinicDay, dayRange, formatDate, formatTime, isDay, shiftDay } from "@/lib/time";

export const metadata: Metadata = { title: "Appointments" };
const PAGE_SIZE = { all: 12, calls: 25, unmarked: 50 };
const statuses = Object.keys(statusLabels) as AppointmentStatus[];

const countWhere = (where: SQL | undefined) => sql<number>`count(*) filter (where ${where})`.mapWith(Number);

export default async function AppointmentsPage({ searchParams }: PageProps<"/appointments">) {
  await requireUser();
  const params = await searchParams;
  const view = params.view === "all" || params.view === "calls" || params.view === "unmarked" ? params.view : "calendar";
  const page = Math.min(100_000, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const today = clinicDay();
  const todayRange = dayRange(today);
  const coming = and(eq(appointments.status, "scheduled"), gte(appointments.startsAt, new Date()));
  const unmarked = and(inArray(appointments.status, ["scheduled", "arrived"]), lt(appointments.startsAt, todayRange.start));

  const [counts] = await db()
    .select({
      all: countWhere(sql`true`),
      today: countWhere(and(gte(appointments.startsAt, todayRange.start), lt(appointments.startsAt, todayRange.end))),
      coming: countWhere(coming),
      calls: countWhere(toCall()),
      unmarked: countWhere(unmarked),
      came: countWhere(inArray(appointments.status, ["arrived", "visited"])),
      noShow: countWhere(eq(appointments.status, "no_show")),
    })
    .from(appointments);

  const tiles = [
    { label: "Today", n: counts.today, icon: CalendarDays, tone: "tone-orange", href: "/appointments" },
    { label: "Coming", n: counts.coming, icon: CalendarClock, tone: "tone-blue", href: "/appointments?view=all&when=coming" },
    { label: "To call", n: counts.calls, icon: PhoneCall, tone: "tone-violet", href: "/appointments?view=calls" },
    { label: "Not marked", n: counts.unmarked, icon: CircleHelp, tone: "tone-gold", href: "/appointments?view=unmarked" },
    { label: "Came", n: counts.came, icon: CalendarCheck, tone: "tone-green", href: "/appointments?view=all&status=came" },
    { label: "No-show", n: counts.noShow, icon: CalendarX, tone: "tone-grey", href: "/appointments?view=all&status=no_show" },
  ];

  return (
    <>
      <PageHeader title="Appointments">
        <Tabs
          items={[
            { href: "/appointments", label: "Calendar", active: view === "calendar" },
            { href: "/appointments?view=all", label: `All (${counts.all.toLocaleString("en")})`, active: view === "all" },
            { href: "/appointments?view=calls", label: "To call", active: view === "calls" },
            { href: "/appointments?view=unmarked", label: "Not marked", active: view === "unmarked" },
          ]}
        />
      </PageHeader>

      <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6">
        {tiles.map(({ label, n, icon: Icon, tone, href }) => (
          <Link key={label} href={href} className={`tone-tile flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 transition hover:-translate-y-0.5 sm:px-4 ${tone}`}>
            <span className="min-w-0">
              <span className="block text-2xl leading-tight font-bold tabular-nums">{n.toLocaleString("en")}</span>
              <span className="block text-xs font-medium sm:text-sm">{label}</span>
            </span>
            <Icon size={22} aria-hidden className="hidden shrink-0 opacity-80 sm:block" />
          </Link>
        ))}
      </div>

      {view === "calendar" && <CalendarView params={params} today={today} />}
      {view === "all" && <AllView params={params} page={page} coming={coming} />}
      {view === "calls" && (
        <Section title="Call to confirm" icon={PhoneCall} tone="violet">
          <p className="border-b border-line px-4 py-3 text-sm text-muted">
            If a client cancels or wants another time, change the booking in Google Calendar too, so that the WhatsApp assistant offers the right slots.
          </p>
          <div className="max-h-[max(24rem,calc(100dvh-25rem))] overflow-y-auto">
            <AppointmentList
              rows={await listAppointments(toCall(), "asc", PAGE_SIZE.calls, (page - 1) * PAGE_SIZE.calls)}
              showDate
              calling
              empty="Every coming booking is confirmed."
            />
          </div>
          <Pages page={page} size={PAGE_SIZE.calls} total={counts.calls} link={(next) => `/appointments?view=calls&page=${next}`} />
        </Section>
      )}
      {view === "unmarked" && (
        <Section title="Past visits to update" icon={ListChecks} tone="gold">
          {counts.unmarked > 0 && <BulkBar key={`${page}-${counts.unmarked}`} />}
          <div className="max-h-[max(24rem,calc(100dvh-25rem))] overflow-y-auto">
            <AppointmentList
              rows={await listAppointments(unmarked, "desc", PAGE_SIZE.unmarked, (page - 1) * PAGE_SIZE.unmarked)}
              showDate
              selectable
              empty="No appointments here."
            />
          </div>
          <Pages page={page} size={PAGE_SIZE.unmarked} total={counts.unmarked} link={(next) => `/appointments?view=unmarked&page=${next}`} />
        </Section>
      )}
    </>
  );
}

type Params = Awaited<PageProps<"/appointments">["searchParams"]>;

/** The month on the left, the chosen day on the right. */
async function CalendarView({ params, today }: { params: Params; today: string }) {
  const asked = typeof params.month === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : null;
  const day = isDay(params.day) ? params.day : asked && !today.startsWith(asked) ? `${asked}-01` : today;
  const month = day.slice(0, 7);
  const shown = monthRange(month);
  const range = dayRange(day);
  const [monthRows, dayRows] = await Promise.all([
    db()
      .select({ startsAt: appointments.startsAt, status: appointments.status })
      .from(appointments)
      .where(and(gte(appointments.startsAt, shown.start), lt(appointments.startsAt, shown.end))),
    listAppointments(and(gte(appointments.startsAt, range.start), lt(appointments.startsAt, range.end))),
  ]);
  const title = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01`));

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_27rem]">
      <Section
        title={title}
        icon={CalendarDays}
        tone="blue"
        aside={
          <span className="flex flex-wrap items-center gap-1.5">
            <Link className="btn btn-sm" aria-label="Previous month" scroll={false} href={`/appointments?month=${shiftDay(`${month}-01`, -1).slice(0, 7)}`}><ChevronLeft size={16} /></Link>
            <Link className="btn btn-sm" scroll={false} href="/appointments">Today</Link>
            <Link className="btn btn-sm" aria-label="Next month" scroll={false} href={`/appointments?month=${shiftDay(`${month}-28`, 4).slice(0, 7)}`}><ChevronRight size={16} /></Link>
            <form className="flex gap-1.5">
              <input key={day} className="input min-h-8 w-auto py-1" type="date" name="day" defaultValue={day} aria-label="Go to date" />
              <button className="btn btn-sm">Go</button>
            </form>
          </span>
        }
      >
        <MonthCalendar month={month} selected={day} rows={monthRows} />
      </Section>
      <Section title={day === today ? `Today, ${formatDate(range.start)}` : formatDate(range.start)} icon={ListChecks} tone="orange" aside={<strong className="tabular-nums">{dayRows.length}</strong>}>
        <div className="max-h-[max(26rem,calc(100dvh-22rem))] overflow-y-auto">
          <AppointmentList rows={dayRows} empty="No appointments on this day." />
        </div>
      </Section>
    </div>
  );
}

/** Every appointment, old and new, one short page at a time. */
async function AllView({ params, page, coming }: { params: Params; page: number; coming: SQL | undefined }) {
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const when = params.when === "coming" || params.when === "past" ? params.when : "";
  const status = params.status === "came" ? "came" : (statuses.find((value) => value === params.status) ?? "");
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const where = and(
    when === "coming" ? coming : when === "past" ? lt(appointments.startsAt, new Date()) : undefined,
    status === "came" ? inArray(appointments.status, ["arrived", "visited"]) : status ? eq(appointments.status, status) : undefined,
    q
      ? or(
          ilike(appointments.bookedName, like),
          ilike(patients.name, like),
          ilike(appointments.treatment, like),
          ilike(appointments.doctor, like),
          digits.length >= 3 ? ilike(patients.phone, `%${digits}%`) : undefined,
        )
      : undefined,
  );
  const [rows, [total]] = await Promise.all([
    listAppointments(where, when === "coming" ? "asc" : "desc", PAGE_SIZE.all, (page - 1) * PAGE_SIZE.all),
    db().select({ n: countWhere(sql`true`) }).from(appointments).leftJoin(patients, eq(patients.id, appointments.patientId)).where(where),
  ]);
  const link = (next: number) => {
    const search = new URLSearchParams({ view: "all" });
    if (when) search.set("when", when);
    if (status) search.set("status", status);
    if (q) search.set("q", q);
    if (next > 1) search.set("page", String(next));
    return `/appointments?${search}`;
  };

  return (
    <Section title={`${total.n.toLocaleString("en")} ${total.n === 1 ? "appointment" : "appointments"}`} icon={CalendarDays} tone="blue">
      <form className="flex flex-wrap gap-2 border-b border-line p-3">
        <input type="hidden" name="view" value="all" />
        <input key={`q${q}`} className="input min-w-48 flex-1" type="search" name="q" defaultValue={q} placeholder="Search name, phone, treatment or doctor" aria-label="Search appointments" />
        <select key={`w${when}`} className="input w-auto" name="when" defaultValue={when} aria-label="Old or new">
          <option value="">Old and new</option>
          <option value="coming">Coming</option>
          <option value="past">Past</option>
        </select>
        <select key={`s${status}`} className="input w-auto" name="status" defaultValue={status} aria-label="Status">
          <option value="">Every status</option>
          <option value="came">Came to the clinic</option>
          {statuses.map((value) => <option key={value} value={value}>{statusLabels[value]}</option>)}
        </select>
        <button className="btn-primary">Show</button>
      </form>
      {rows.length === 0 ? (
        <Empty>No appointments found.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="tone-thead">
              <tr>{["Date and time", "Client", "Treatment", "Doctor", "Status", "Paid", ""].map((name) => <th key={name} className="px-4 py-2.5 font-medium whitespace-nowrap">{name}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.id} className={`tone-row ${statusTone[row.status]}`}>
                  <td className="px-4 py-2 whitespace-nowrap"><strong className="tabular-nums">{formatTime(row.startsAt)}</strong><span className="block text-xs text-muted">{formatDate(row.startsAt)}</span></td>
                  <td className="px-4 py-2">
                    <Link href={row.patientId ? `/patients/${row.patientId}` : `/appointments/${row.id}`} className="flex items-center gap-2.5 font-semibold hover:text-brand-600">
                      <Avatar name={row.bookedName} seed={row.phone} size="size-8" />
                      <span>{row.bookedName}<span className="block text-xs font-normal whitespace-nowrap text-muted tabular-nums">{formatPhone(row.phone)}</span></span>
                    </Link>
                  </td>
                  <td className="px-4 py-2">{row.treatmentDone ?? row.treatment ?? "-"}{row.sessionNo && `, session ${row.sessionNo}`}</td>
                  <td className="px-4 py-2">{row.doctor ?? "-"}</td>
                  <td className="px-4 py-2"><span className="flex flex-wrap gap-1.5"><StatusBadge status={row.status} /><CallBadge visit={row} /><TravelBadge city={row.city} /></span></td>
                  <td className="px-4 py-2 whitespace-nowrap tabular-nums">{row.paid ? pkr(row.paid) : "-"}</td>
                  <td className="px-4 py-2 text-right"><Link href={`/appointments/${row.id}`} className="btn btn-sm">Details</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pages page={page} size={PAGE_SIZE.all} total={total.n} link={link} />
    </Section>
  );
}
