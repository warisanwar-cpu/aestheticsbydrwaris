/** Used until an admin changes them on the Settings page. The same facts as the WhatsApp assistant gives. */
export const CLINIC_DEFAULTS = {
  name: "Dr. Waris Anwar Aesthetics",
  phone: "",
  address: "24-P Gulberg 2, Lahore",
  mapUrl: "https://maps.app.goo.gl/jVXVPbnEwf6x9ojk9",
  doctors: ["Dr. Waris Anwar", "Senior Doctor", "Hair Expert"],
  // 0 is Sunday.
  closedDays: [0],
  opensAt: "11:00",
  closesAt: "20:00",
};
export type Clinic = typeof CLINIC_DEFAULTS;

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const local = (date: Date) => new Date(date.getTime() + 5 * 3_600_000);
export const isClosedDay = (date: Date, clinic: Clinic) => clinic.closedDays.includes(local(date).getUTCDay());

/** Why nobody can be booked at this time, or null when the clinic is open. */
export function closedReason(date: Date, clinic: Clinic) {
  if (isClosedDay(date, clinic)) return `The clinic is closed on ${WEEKDAYS[local(date).getUTCDay()]}s. Choose another day.`;
  const time = local(date).toISOString().slice(11, 16);
  if (time < clinic.opensAt || time >= clinic.closesAt) return `The clinic is open from ${clock(clinic.opensAt)} to ${clock(clinic.closesAt)}. Choose a time in between.`;
  return null;
}

/** Moves a session that falls on a closed day to the next open day. */
export function nextOpenDay(date: Date, clinic: Clinic) {
  let day = date;
  for (let i = 0; i < 6 && isClosedDay(day, clinic); i++) day = new Date(day.getTime() + 86_400_000);
  return day;
}

/** "20:00" as "8:00 pm". */
export function clock(time: string) {
  const [hour, minute] = time.split(":");
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "am" : "pm"}`;
}

/** Lives outside Lahore, so has to travel for a visit. False when the city is not known. */
export const fromAway = (city: string | null | undefined) => Boolean(city?.trim()) && !/lahore|\blhr\b|لاہور/i.test(city!);
