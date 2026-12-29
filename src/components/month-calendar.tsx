import Link from "next/link";
import type { AppointmentRow } from "./appointment-list";
import type { AppointmentStatus } from "@/db/schema";
import { clinicDay, dayRange, shiftDay } from "@/lib/time";
import { statusLabels } from "./ui";

const colors: Record<AppointmentStatus, string> = {
  scheduled: "bg-sky text-white",
  arrived: "bg-plum text-white",
  visited: "bg-green-700 text-white",
  no_show: "bg-gold text-ink",
  cancelled: "bg-ink/15 text-ink",
};
const statuses = Object.keys(colors) as AppointmentStatus[];

/** Monday-first weeks that cover the month of `month` (YYYY-MM). */
export function monthDays(month: string) {
  const first = `${month}-01`;
  const weekday = (new Date(first).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const cells = Math.ceil((weekday + daysInMonth) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => shiftDay(first, i - weekday));
}

/** A month at a glance: every day shows how many appointments it has, by status. */
export function MonthCalendar({ month, selected, rows }: { month: string; selected: string; rows: Pick<AppointmentRow, "startsAt" | "status">[] }) {
  const byDay = Map.groupBy(rows, (row) => clinicDay(row.startsAt));
  const today = clinicDay();
  return (
    <div className="p-3">
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => (
          <p key={name} className="text-center text-xs font-semibold text-muted">{name}</p>
        ))}
        {monthDays(month).map((day) => {
          const visits = byDay.get(day) ?? [];
          const counts = statuses.map((status) => ({ status, n: visits.filter((visit) => visit.status === status).length })).filter(({ n }) => n > 0);
          return (
            <Link
              key={day}
              href={`/appointments?day=${day}`}
              scroll={false}
              aria-current={day === selected ? "date" : undefined}
              aria-label={`${day}: ${counts.map(({ status, n }) => `${n} ${statusLabels[status]}`).join(", ") || "no appointments"}`}
              className={`flex min-h-16 min-w-0 flex-col rounded-xl border p-1.5 transition hover:border-brand-500 hover:shadow-md sm:min-h-[4.75rem] sm:rounded-2xl sm:p-2 ${
                day === selected ? "border-brand-500 bg-brand-100 ring-2 ring-brand-500" : visits.length ? "border-ink/10 bg-brand-50" : "border-line bg-white"
              } ${day.startsWith(month) ? "" : "opacity-40"}`}
            >
              <span className={`grid size-6 place-items-center rounded-full text-xs font-bold tabular-nums ${day === today ? "bg-brand-600 text-white" : ""}`}>{Number(day.slice(8))}</span>
              <span className="mt-auto flex flex-wrap gap-0.5 sm:gap-1">
                {counts.map(({ status, n }) => (
                  <span key={status} title={`${n} ${statusLabels[status]}`} className={`min-w-5 rounded-full px-1 text-center text-xs font-bold tabular-nums ${colors[status]}`}>{n}</span>
                ))}
              </span>
            </Link>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-muted">
        {statuses.map((status) => (
          <li key={status} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-2.5 rounded-full ${colors[status]}`} /> {statusLabels[status]}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function monthRange(month: string) {
  const days = monthDays(month);
  return { start: dayRange(days[0]).start, end: dayRange(days[days.length - 1]).end };
}
