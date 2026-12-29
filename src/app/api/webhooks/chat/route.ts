import { and, between, eq, like, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { messages, patients } from "@/db/schema";
import { wantsFollowUp } from "@/lib/follow-up";
import { normalizePhone } from "@/lib/phone";
import { asText, readObject, rejectWebhook } from "@/lib/webhook";

const DUPLICATE_WINDOW_MS = 2 * 60_000;

function parseTime(value: string): Date {
  // WhatsApp sends unix seconds; the Google Sheet has ISO text.
  const date = /^\d{10}$/.test(value) ? new Date(Number(value) * 1000) : new Date(value);
  return value && !Number.isNaN(date.getTime()) ? date : new Date();
}

export async function POST(request: Request) {
  const rejected = rejectWebhook(request);
  if (rejected) return rejected;

  const body = await readObject(request);
  if (!body) return Response.json({ error: "Expected a JSON object" }, { status: 400 });

  const messageId = asText(body.messageId);
  const phone = normalizePhone(asText(body.waId), true);
  // Delivery receipts also reach the workflow and carry no message.
  if (!messageId || !phone) return Response.json({ ok: true, skipped: "no message" });

  const type = asText(body.type) || "text";
  const text = asText(body.text) || `[${type} received]`;
  const reply = asText(body.reply);
  const sentAt = parseTime(asText(body.timestamp));
  const sentAtIso = sentAt.toISOString();
  const needsFollowUp = wantsFollowUp({ type, reply, sentAt });

  const result = await db().transaction(async (tx) => {
    const [patient] = await tx
      .insert(patients)
      .values({
        phone,
        name: asText(body.name) || null,
        source: "whatsapp",
        createdAt: sentAt,
      })
      .onConflictDoUpdate({
        target: patients.phone,
        set: {
          name: sql`coalesce(${patients.name}, excluded.name)`,
          createdAt: sql`least(${patients.createdAt}, excluded.created_at)`,
        },
      })
      .returning({ id: patients.id });

    // The same message can arrive both live and from the sheet.
    const [existing] = await tx
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(
          eq(messages.patientId, patient.id),
          eq(messages.direction, "in"),
          sql`lower(${messages.body}) = lower(${text})`,
          between(
            messages.sentAt,
            new Date(sentAt.getTime() - DUPLICATE_WINDOW_MS),
            new Date(sentAt.getTime() + DUPLICATE_WINDOW_MS),
          ),
          body.imported === true ? undefined : or(eq(messages.externalId, messageId), like(messages.externalId, "sheet-%")),
        ),
      )
      .limit(1);
    if (existing) return { patientId: patient.id, duplicate: true };

    const inserted = await tx
      .insert(messages)
      .values({ patientId: patient.id, direction: "in", type, body: text, externalId: messageId, sentAt })
      .onConflictDoNothing({ target: messages.externalId })
      .returning({ id: messages.id });
    if (!inserted.length) return { patientId: patient.id, duplicate: true };

    if (reply) {
      await tx.insert(messages).values({
        patientId: patient.id,
        direction: "out",
        body: reply,
        sentAt: new Date(sentAt.getTime() + 1000),
      });
    }
    await tx
      .update(patients)
      .set({
        lastMessageAt: sql`greatest(${patients.lastMessageAt}, ${sentAtIso}::timestamptz)`,
        ...(needsFollowUp ? { needsFollowUp: true } : {}),
      })
      .where(eq(patients.id, patient.id));
    return { patientId: patient.id, duplicate: false };
  });

  return Response.json({ ok: true, ...result });
}
