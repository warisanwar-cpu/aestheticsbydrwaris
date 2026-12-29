import "server-only";
import { asc, desc, eq, getTableColumns, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { appointments, messages, patients } from "@/db/schema";

export function listAppointments(where: SQL | undefined, order: "asc" | "desc" = "asc", limit = 200) {
  return db()
    .select({ ...getTableColumns(appointments), phone: patients.phone })
    .from(appointments)
    .leftJoin(patients, eq(patients.id, appointments.patientId))
    .where(where)
    .orderBy((order === "asc" ? asc : desc)(appointments.startsAt))
    .limit(limit);
}

/** Newest first. */
export function listMessages(patientId: number, limit = 200) {
  return db()
    .select()
    .from(messages)
    .where(eq(messages.patientId, patientId))
    .orderBy(desc(messages.sentAt), desc(messages.id))
    .limit(limit);
}
