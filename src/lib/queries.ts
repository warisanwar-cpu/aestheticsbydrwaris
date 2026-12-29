import "server-only";
import { and, asc, desc, eq, getTableColumns, gte, isNull, ne, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { appointments, messages, patients, users } from "@/db/schema";

export function listAppointments(where: SQL | undefined, order: "asc" | "desc" = "asc", limit = 200) {
  return db()
    .select({ ...getTableColumns(appointments), phone: patients.phone, caller: users.name })
    .from(appointments)
    .leftJoin(patients, eq(patients.id, appointments.patientId))
    .leftJoin(users, eq(users.id, appointments.calledBy))
    .where(where)
    .orderBy((order === "asc" ? asc : desc)(appointments.startsAt))
    .limit(limit);
}

/** Coming bookings that staff still have to confirm by phone. */
export const toCall = () =>
  and(
    eq(appointments.status, "scheduled"),
    gte(appointments.startsAt, new Date()),
    or(isNull(appointments.callResult), ne(appointments.callResult, "confirmed")),
  );

/** Newest first. */
export function listMessages(patientId: number, limit = 200) {
  return db()
    .select()
    .from(messages)
    .where(eq(messages.patientId, patientId))
    .orderBy(desc(messages.sentAt), desc(messages.id))
    .limit(limit);
}
