import Link from "next/link";
import type { AppointmentRow } from "./appointment-list";
import type { AppointmentStatus } from "@/db/schema";
import { clinicDay, dayRange, formatTime, shiftDay } from "@/lib/time";
import { statusLabels } from "./ui";

const dots: Record<AppointmentStatus, string> = {
  scheduled: "bg-sky",
  arrived: "bg-plum",
  visited: "bg-leaf",
  no_show: "bg-gold",
  cancelled: "bg-ink/30",
};
const PER_DAY = 3;

/** Monday-first weeks that cover the month of `month` (YYYY-MM). */
export function monthDays(month: string) {
  const first = `${month}-01`;
  const weekday = (new Date(first).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const cells = Math.ceil((weekday + daysInMonth) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => shiftDay(first, i - weekday));
}

export function MonthCalendar({ month, rows }: { month: string; rows: AppointmentRow[] }) {
  const byDay = Map.groupBy(rows, (row) => clinicDay(row.startsAt));
  const today = clinicDay();
  return (
    <div className="p-3">
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-muted">
        {(Object.keys(dots) as AppointmentStatus[]).map((status) => (
          <li key={status} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-2 rounded-full ${dots[status]}`} /> {statusLabels[status]}
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto">
        <div className="grid min-w-[52rem] grid-cols-7 gap-1.5">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => (
            <p key={name} className="px-2 text-xs font-semibold text-muted">{name}</p>
          ))}
          {monthDays(month).map((day) => {
            const visits = byDay.get(day) ?? [];
            const inMonth = day.startsWith(month);
            return (
              <Link
                key={day}
                href={`/appointments?day=${day}`}
                aria-label={`${day}: ${visits.length} appointments`}
                className={`min-h-28 min-w-0 rounded-2xl border p-2 text-xs transition hover:border-brand-500 ${
                  day === today ? "border-brand-500 bg-brand-50" : "border-line bg-white"
                } ${inMonth ? "" : "opacity-45"}`}
              >
                <span className="mb-1 flex items-center justify-between">
                  <span className="font-semibold tabular-nums">{Number(day.slice(8))}</span>
                  {visits.length > 0 && <span className="rounded-full bg-ink px-1.5 font-semibold text-white tabular-nums">{visits.length}</span>}
                </span>
                {visits.slice(0, PER_DAY).map((visit) => (
                  <span key={visit.id} className="flex items-center gap-1.5 py-0.5">
                    <span aria-hidden className={`size-2 shrink-0 rounded-full ${dots[visit.status]}`} />
                    <span className="truncate">{formatTime(visit.startsAt)} {visit.bookedName}</span>
                  </span>
                ))}
                {visits.length > PER_DAY && <span className="text-muted">+{visits.length - PER_DAY} more</span>}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function monthRange(month: string) {
  const days = monthDays(month);
  return { start: dayRange(days[0]).start, end: dayRange(days[days.length - 1]).end };
}
