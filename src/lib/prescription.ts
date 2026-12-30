import type { Appointment } from "@/db/schema";
import { clinicDay } from "./time";

type Visit = Pick<Appointment, "status" | "startsAt" | "treatment" | "treatmentDone">;

/**
 * What a new prescription starts with. The procedure comes from today's appointment, or else the
 * last visit, or else the next booking. The next visit is the first booking after today.
 */
export function prescriptionDefaults(visits: Visit[], now = new Date()) {
  const today = clinicDay(now);
  const sorted = visits.filter((visit) => visit.status !== "cancelled" && visit.status !== "no_show").sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const came = (visit: Visit) => visit.status === "arrived" || visit.status === "visited";
  const isToday = (visit: Visit) => clinicDay(visit.startsAt) === today;
  const coming = sorted.find((visit) => visit.status === "scheduled" && clinicDay(visit.startsAt) > today);
  const current = sorted.findLast((visit) => came(visit) && isToday(visit)) ?? sorted.find(isToday) ?? sorted.findLast(came) ?? coming;
  return {
    procedure: current?.treatmentDone ?? current?.treatment ?? "",
    nextVisit: coming && coming !== current ? clinicDay(coming.startsAt) : "",
  };
}
