import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { appointments, insights, patients } from "@/db/schema";
import { parseEvent } from "./calendar-event";
import { refreshStage } from "./stage";

type EventTime = { dateTime?: string } | undefined;
/** The parts of a Google Calendar event that the CRM uses. */
export type CalendarEvent = {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  created?: string;
  start?: EventTime;
  end?: EventTime;
};

const toDate = (value: EventTime) => {
  const date = new Date(value?.dateTime ?? "");
  return Number.isNaN(date.getTime()) ? null : date;
};

/** Adds, updates or cancels the appointment behind a calendar event. */
export async function ingestEvent(event: CalendarEvent) {
  if (event.status === "cancelled") {
    const [row] = await db()
      .update(appointments)
      .set({ status: "cancelled" })
      // Never undo a result that staff already recorded.
      .where(and(eq(appointments.googleEventId, event.id), eq(appointments.status, "scheduled")))
      .returning({ patientId: appointments.patientId });
    if (row?.patientId) await refreshStage(row.patientId);
    return { cancelled: Boolean(row) };
  }

  const startsAt = toDate(event.start);
  if (!startsAt) return { skipped: "all-day event" };
  const endsAt = toDate(event.end) ?? new Date(startsAt.getTime() + 30 * 60_000);
  const created = new Date(event.created ?? "");
  const bookedAt = Number.isNaN(created.getTime()) ? new Date() : created;
  const { name, phone, treatment, notes } = parseEvent(
    event.summary ?? "",
    event.description ?? "",
  );

  const { patientId, isNew } = await db().transaction(async (tx) => {
    let patientId: number | null = null;
    if (phone) {
      const [patient] = await tx
        .insert(patients)
        .values({ phone, name, treatment, source: "calendar", createdAt: bookedAt })
        .onConflictDoUpdate({
          target: patients.phone,
          set: {
            name: sql`coalesce(${patients.name}, excluded.name)`,
            createdAt: sql`least(${patients.createdAt}, excluded.created_at)`,
            treatment: sql`coalesce(${patients.treatment}, excluded.treatment)`,
          },
        })
        .returning({ id: patients.id });
      patientId = patient.id;

      // Staff may have entered the same visit in the CRM first: link, don't duplicate.
      const [manual] = await tx
        .select({ id: appointments.id })
        .from(appointments)
        .where(
          and(
            eq(appointments.patientId, patientId),
            eq(appointments.startsAt, startsAt),
            isNull(appointments.googleEventId),
          ),
        )
        .limit(1);
      const [known] = await tx
        .select({ id: appointments.id })
        .from(appointments)
        .where(eq(appointments.googleEventId, event.id));
      if (manual && !known) {
        await tx
          .update(appointments)
          .set({ googleEventId: event.id })
          .where(eq(appointments.id, manual.id));
      }
    }

    const details = { patientId, bookedName: name, treatment, notes, startsAt, endsAt };
    const [row] = await tx
      .insert(appointments)
      .values({ googleEventId: event.id, ...details })
      .onConflictDoUpdate({
        target: appointments.googleEventId,
        set: {
          ...details,
          notes: sql`coalesce(excluded.notes, ${appointments.notes})`,
          // A new time has to be confirmed again.
          callResult: sql`case when ${appointments.startsAt} = excluded.starts_at then ${appointments.callResult} end`,
        },
      })
      .returning({ isNew: sql<boolean>`xmax = 0` });
    return { patientId, isNew: row.isNew };
  });

  if (patientId) {
    await refreshStage(patientId, { reopen: isNew });
    await db().update(insights).set({ stale: true }).where(eq(insights.patientId, patientId));
  }
  return { patientId, created: isNew };
}
