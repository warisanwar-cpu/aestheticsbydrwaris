import type { Appointment, ComingVisit, Prescription } from "@/db/schema";
import { clinicDay } from "./time";

export type PrescriptionDefaults = { procedure: string; firstVisit: string; comingVisits: ComingVisit[] };
type Visit = Pick<Appointment, "status" | "startsAt" | "treatment" | "treatmentDone">;

/**
 * What a new prescription starts with. The procedure comes from today's appointment, or else the
 * last visit, a past booking that nobody marked yet, the next booking, or the patient's details.
 * The first visit is the earliest booking, the next visits are the other ones after today.
 */
export function prescriptionDefaults(visits: Visit[], treatment: string | null, now = new Date()): PrescriptionDefaults {
  const today = clinicDay(now);
  const sorted = visits.filter((visit) => visit.status !== "cancelled" && visit.status !== "no_show").sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const came = (visit: Visit) => visit.status === "arrived" || visit.status === "visited";
  const isToday = (visit: Visit) => clinicDay(visit.startsAt) === today;
  const first = sorted[0];
  const later = sorted.filter((visit) => visit !== first && visit.status === "scheduled" && clinicDay(visit.startsAt) > today);
  const current = sorted.findLast((visit) => came(visit) && isToday(visit)) ?? sorted.find(isToday) ?? sorted.findLast(came) ?? sorted.findLast((visit) => clinicDay(visit.startsAt) < today) ?? first;
  return {
    procedure: current?.treatmentDone || current?.treatment || treatment || "",
    firstVisit: first ? clinicDay(first.startsAt) : "",
    comingVisits: later.slice(0, 12).map((visit) => ({ at: clinicDay(visit.startsAt), treatment: visit.treatment })),
  };
}

/** A saved prescription's next visits by day, earliest first. */
export function visitsOf({ nextVisit, comingVisits }: Pick<Prescription, "nextVisit" | "comingVisits">): ComingVisit[] {
  const visits = comingVisits.map((visit) => ({ ...visit, at: visit.at.length > 10 ? clinicDay(new Date(visit.at)) : visit.at }));
  if (nextVisit && !visits.some((visit) => visit.at === nextVisit)) visits.push({ at: nextVisit, treatment: null });
  return visits.sort((a, b) => a.at.localeCompare(b.at));
}
