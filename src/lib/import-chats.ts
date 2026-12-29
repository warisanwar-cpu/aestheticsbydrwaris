import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { messages, patients } from "@/db/schema";
import type { SheetChat } from "./chat-sheet";
import { wantsFollowUp } from "./follow-up";

const CHUNK = 500;
const DUPLICATE_WINDOW_MS = 2 * 60_000;

function* chunks<T>(items: T[]) {
  for (let i = 0; i < items.length; i += CHUNK) yield items.slice(i, i + CHUNK);
}

/** Adds old chats. Messages that are already in the CRM are left alone. */
export async function importChats(chats: SheetChat[]) {
  const range = new Map<string, { first: Date; last: Date }>();
  for (const { phone, sentAt } of chats) {
    const seen = range.get(phone);
    range.set(phone, {
      first: !seen || sentAt < seen.first ? sentAt : seen.first,
      last: !seen || sentAt > seen.last ? sentAt : seen.last,
    });
  }

  return db().transaction(async (tx) => {
    // One import at a time, also while two versions run during a deploy.
    await tx.execute(sql`select pg_advisory_xact_lock(7301)`);
    const ids = new Map<string, number>();
    for (const part of chunks([...range])) {
      const rows = await tx
        .insert(patients)
        .values(part.map(([phone, { first, last }]) => ({ phone, source: "whatsapp" as const, createdAt: first, lastMessageAt: last })))
        .onConflictDoUpdate({
          target: patients.phone,
          set: {
            createdAt: sql`least(${patients.createdAt}, excluded.created_at)`,
            lastMessageAt: sql`greatest(${patients.lastMessageAt}, excluded.last_message_at)`,
          },
        })
        .returning({ id: patients.id, phone: patients.phone });
      for (const row of rows) if (row.phone) ids.set(row.phone, row.id);
    }

    // The same message may have arrived live, under WhatsApp's own id.
    const key = (patientId: number, text: string) => `${patientId}|${text.toLowerCase()}`;
    const known = new Map<string, number[]>();
    const knownIds = new Set<string>();
    for (const part of chunks([...ids.values()])) {
      const rows = await tx
        .select({ patientId: messages.patientId, body: messages.body, sentAt: messages.sentAt, externalId: messages.externalId })
        .from(messages)
        .where(and(inArray(messages.patientId, part), eq(messages.direction, "in")));
      for (const row of rows) {
        const k = key(row.patientId, row.body);
        known.set(k, [...(known.get(k) ?? []), row.sentAt.getTime()]);
        if (row.externalId) knownIds.add(row.externalId);
      }
    }

    const fresh = chats.filter((chat) => {
      if (knownIds.has(chat.externalId)) return false;
      knownIds.add(chat.externalId);
      const times = known.get(key(ids.get(chat.phone)!, chat.text)) ?? [];
      return !times.some((time) => Math.abs(time - chat.sentAt.getTime()) < DUPLICATE_WINDOW_MS);
    });
    for (const part of chunks(fresh)) {
      await tx
        .insert(messages)
        .values(
          part.flatMap((chat) => {
            const patientId = ids.get(chat.phone)!;
            const incoming = {
              patientId,
              direction: "in" as "in" | "out",
              type: chat.type as string,
              body: chat.text,
              externalId: chat.externalId as string | null,
              sentAt: chat.sentAt,
            };
            if (!chat.reply) return [incoming];
            const reply = { ...incoming, direction: "out" as const, type: "text", body: chat.reply, externalId: null, sentAt: new Date(chat.sentAt.getTime() + 1000) };
            return [incoming, reply];
          }),
        );
    }
    const waiting = [...new Set(fresh.filter(wantsFollowUp).map((chat) => ids.get(chat.phone)!))];
    if (waiting.length) await tx.update(patients).set({ needsFollowUp: true }).where(inArray(patients.id, waiting));
    return { added: fresh.length, duplicates: chats.length - fresh.length, patients: ids.size };
  });
}
