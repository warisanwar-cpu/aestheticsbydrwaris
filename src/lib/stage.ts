import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { appointments, patients, type Stage } from "@/db/schema";

/** Works out lead / booked / visited from the patient's appointments. */
export async function refreshStage(patientId: number, options = { reopen: false }) {
  const rows = await db()
    .selectDistinct({ status: appointments.status })
    .from(appointments)
    .where(eq(appointments.patientId, patientId));
  const has = (status: string) => rows.some((row) => row.status === status);
  const stage: Stage = has("visited") ? "visited" : has("scheduled") ? "booked" : "lead";
  await db()
    .update(patients)
    .set({ stage })
    .where(
      and(
        eq(patients.id, patientId),
        // "closed" is set by staff; only a new booking reopens it.
        options.reopen ? undefined : ne(patients.stage, "closed"),
      ),
    );
}
