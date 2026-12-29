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
export const formatDateTime = (d: Date) => `${formatDate(d)}, ${formatTime(d)}`;

export function greeting(now: Date) {
  const hour = (now.getUTCHours() + 5) % 24;
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** YYYY-MM-DD in clinic time. */
export const clinicDay = (d = new Date()) => isoDay.format(d);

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

/** Parses the value of <input type="datetime-local"> as clinic time. */
export function parseClinicDateTime(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00${OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date;
}
