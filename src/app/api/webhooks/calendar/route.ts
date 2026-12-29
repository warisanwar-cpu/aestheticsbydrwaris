import { ingestEvent, type CalendarEvent } from "@/lib/calendar-ingest";
import { readObject, rejectWebhook } from "@/lib/webhook";

/** Receives a Google Calendar event as `{ event }` when it is created, changed or cancelled. */
export async function POST(request: Request) {
  const rejected = rejectWebhook(request);
  if (rejected) return rejected;

  const event = (await readObject(request))?.event as CalendarEvent | undefined;
  if (!event || typeof event.id !== "string" || !event.id) {
    return Response.json({ error: "Expected { event: { id, ... } }" }, { status: 400 });
  }
  return Response.json({ ok: true, ...(await ingestEvent(event)) });
}
