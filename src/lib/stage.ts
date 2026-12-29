import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { appointments, patients, type AppointmentStatus, type Stage } from "@/db/schema";

/** Works out the pipeline stage from the patient's appointments. */
export async function refreshStage(patientId: number, options = { reopen: false }) {
  const rows = await db()
    .selectDistinct({ status: appointments.status })
    .from(appointments)
    .where(eq(appointments.patientId, patientId));
  const has = (status: AppointmentStatus) => rows.some((row) => row.status === status);
  // A returning patient with a new booking goes back to "booked".
  const stage: Stage = has("arrived")
    ? "arrived"
    : has("scheduled")
      ? "booked"
      : has("visited")
        ? "visited"
        : has("no_show")
          ? "no_show"
          : "lead";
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
