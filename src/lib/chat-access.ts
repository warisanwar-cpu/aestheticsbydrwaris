import "server-only";
import { and, count, desc, eq, inArray, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { chatRequests, patients, users } from "@/db/schema";
import { readsChats, type Role } from "./roles";

/** Doctors read a client's WhatsApp chat only after staff or an admin has shared it with them. */
export async function canReadChat(user: { id: number; role: Role }, patientId: number) {
  if (readsChats(user.role)) return true;
  const [shared] = await db()
    .select({ id: chatRequests.id })
    .from(chatRequests)
    .where(and(eq(chatRequests.patientId, patientId), eq(chatRequests.requestedBy, user.id), eq(chatRequests.status, "shared")))
    .limit(1);
  return Boolean(shared);
}

const answerer = alias(users, "answerer");

/** Newest first. */
export function listChatRequests(where: SQL | undefined, limit = 100) {
  return db()
    .select({
      id: chatRequests.id,
      patientId: chatRequests.patientId,
      reason: chatRequests.reason,
      status: chatRequests.status,
      createdAt: chatRequests.createdAt,
      answeredAt: chatRequests.answeredAt,
      name: patients.name,
      phone: patients.phone,
      doctor: users.name,
      answeredBy: answerer.name,
    })
    .from(chatRequests)
    .innerJoin(patients, eq(patients.id, chatRequests.patientId))
    .innerJoin(users, eq(users.id, chatRequests.requestedBy))
    .leftJoin(answerer, eq(answerer.id, chatRequests.answeredBy))
    .where(where)
    .orderBy(desc(chatRequests.createdAt), desc(chatRequests.id))
    .limit(limit);
}
export type ChatRequestRow = Awaited<ReturnType<typeof listChatRequests>>[number];

export const isOpen = () => inArray(chatRequests.status, ["pending", "shared"]);

export async function countPendingRequests() {
  const [row] = await db().select({ n: count() }).from(chatRequests).where(eq(chatRequests.status, "pending"));
  return row.n;
}
