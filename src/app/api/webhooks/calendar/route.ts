import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { appointments, patients } from "@/db/schema";
import { parseEvent } from "@/lib/calendar-event";
import { refreshStage } from "@/lib/stage";
import { asText, readObject, rejectWebhook } from "@/lib/webhook";

type EventTime = { dateTime?: string } | undefined;

const toDate = (value: EventTime) => {
  const date = new Date(value?.dateTime ?? "");
  return Number.isNaN(date.getTime()) ? null : date;
};

/** Receives a Google Calendar event as `{ event }` when it is created, changed or cancelled. */
export async function POST(request: Request) {
  const rejected = rejectWebhook(request);
  if (rejected) return rejected;

  const event = (await readObject(request))?.event as Record<string, unknown> | undefined;
  const eventId = asText(event?.id);
  if (!event || !eventId) {
    return Response.json({ error: "Expected { event: { id, ... } }" }, { status: 400 });
  }

  if (event.status === "cancelled") {
    const [row] = await db()
      .update(appointments)
      .set({ status: "cancelled" })
      // Never undo a result that staff already recorded.
      .where(and(eq(appointments.googleEventId, eventId), eq(appointments.status, "scheduled")))
      .returning({ patientId: appointments.patientId });
    if (row?.patientId) await refreshStage(row.patientId);
    return Response.json({ ok: true, cancelled: Boolean(row) });
  }

  const startsAt = toDate(event.start as EventTime);
  if (!startsAt) return Response.json({ ok: true, skipped: "all-day event" });
  const endsAt = toDate(event.end as EventTime) ?? new Date(startsAt.getTime() + 30 * 60_000);
  const { name, phone, treatment, notes } = parseEvent(
    asText(event.summary),
    asText(event.description),
  );

  const { patientId, isNew } = await db().transaction(async (tx) => {
    let patientId: number | null = null;
    if (phone) {
      const [patient] = await tx
        .insert(patients)
        .values({ phone, name, treatment, source: "calendar" })
        .onConflictDoUpdate({
          target: patients.phone,
          set: {
            name: sql`coalesce(${patients.name}, excluded.name)`,
            treatment: sql`coalesce(excluded.treatment, ${patients.treatment})`,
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
        .where(eq(appointments.googleEventId, eventId));
      if (manual && !known) {
        await tx
          .update(appointments)
          .set({ googleEventId: eventId })
          .where(eq(appointments.id, manual.id));
      }
    }

    const details = { patientId, bookedName: name, treatment, notes, startsAt, endsAt };
    const [row] = await tx
      .insert(appointments)
      .values({ googleEventId: eventId, ...details })
      .onConflictDoUpdate({
        target: appointments.googleEventId,
        set: { ...details, notes: sql`coalesce(excluded.notes, ${appointments.notes})` },
      })
      .returning({ isNew: sql<boolean>`xmax = 0` });
    return { patientId, isNew: row.isNew };
  });

  if (patientId) await refreshStage(patientId, { reopen: isNew });
  return Response.json({ ok: true, patientId, created: isNew });
}
