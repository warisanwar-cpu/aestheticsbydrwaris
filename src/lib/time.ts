// The clinic runs on Pakistan time (UTC+5, no daylight saving).
const ZONE = "Asia/Karachi";
const OFFSET = "+05:00";
const DAY_MS = 86_400_000;

const formatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, ...options });

const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE });
const dateFmt = formatter({ weekday: "short", day: "numeric", month: "short", year: "numeric" });
const timeFmt = formatter({ hour: "numeric", minute: "2-digit", hour12: true });

export const formatDate = (d: Date) => dateFmt.format(d);
export const formatTime = (d: Date) => timeFmt.format(d);
const shortFmt = formatter({ day: "numeric", month: "short", year: "2-digit" });
export const shortDate = (d: Date) => shortFmt.format(d);
export const formatDateTime = (d: Date) => `${formatDate(d)}, ${formatTime(d)}`;

export function greeting(now: Date) {
  const hour = (now.getUTCHours() + 5) % 24;
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** YYYY-MM-DD in clinic time. */
export const clinicDay = (d = new Date()) => isoDay.format(d);

/** "2026-12-30" as "Wed, 30 Dec 2026". */
export const dayText = (day: string) => formatDate(new Date(`${day}T12:00:00+05:00`));

export const isDay = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value));

export function dayRange(day: string) {
  const start = new Date(`${day}T00:00:00${OFFSET}`);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

export const shiftDay = (day: string, by: number) =>
  clinicDay(new Date(dayRange(day).start.getTime() + by * DAY_MS));

/** The value for <input type="datetime-local"> in clinic time. */
export const toClinicInput = (d: Date) => new Date(d.getTime() + 5 * 3_600_000).toISOString().slice(0, 16);

export const REPEATS = {
  "1w": "Every week",
  "2w": "Every 2 weeks",
  "3w": "Every 3 weeks",
  "1m": "Every month",
  "2m": "Every 2 months",
  "3m": "Every 3 months",
} as const;
export type Repeat = keyof typeof REPEATS;

/** Session times at the same clinic hour. The 31st falls back to a shorter month's last day. */
export function sessionDates(first: Date, repeat: Repeat, count: number): Date[] {
  const step = Number(repeat[0]);
  return Array.from({ length: count }, (_, i) => {
    if (repeat[1] === "w") return new Date(first.getTime() + i * step * 7 * DAY_MS);
    const local = new Date(first.getTime() + 5 * 3_600_000);
    const day = local.getUTCDate();
    local.setUTCDate(1);
    local.setUTCMonth(local.getUTCMonth() + i * step);
    const lastDay = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0)).getUTCDate();
    local.setUTCDate(Math.min(day, lastDay));
    return new Date(local.getTime() - 5 * 3_600_000);
  });
}

/** Parses the value of <input type="datetime-local"> as clinic time. */
export function parseClinicDateTime(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00${OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date;
}
