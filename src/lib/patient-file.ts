import "server-only";
import { asc, eq } from "drizzle-orm";
import { statusLabels, sourceLabels } from "@/components/ui";
import { db } from "@/db";
import { appointments, insights, notes, patients, prescriptions, users } from "@/db/schema";
import { METHODS, pkr } from "./money";
import { chatTimes, kind, listAppointments, loadCare } from "./queries";

export type HistoryEvent = {
  key: string;
  at: Date;
  type: "Inquiry" | "Call" | "Visit" | "Procedure" | "Prescription" | "Payment" | "Note";
  title: string;
  detail?: string | null;
  status?: string;
  person?: string | null;
  amount?: number;
};

const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(". ") || null;

/** One patient from the first message to the last payment. Lists run from old to new. */
export async function loadPatientFile(id: number) {
  const [[found], visits, care, noteRows, [insight], chatted, rx] = await Promise.all([
    db().select({ patient: patients, kind }).from(patients).leftJoin(insights, eq(insights.patientId, patients.id)).where(eq(patients.id, id)),
    listAppointments(eq(appointments.patientId, id), "asc", 1000),
    loadCare(id),
    db()
      .select({ id: notes.id, body: notes.body, createdAt: notes.createdAt, author: users.name })
      .from(notes)
      .leftJoin(users, eq(users.id, notes.authorId))
      .where(eq(notes.patientId, id))
      .orderBy(asc(notes.createdAt)),
    db().select().from(insights).where(eq(insights.patientId, id)),
    chatTimes(id),
    db().select().from(prescriptions).where(eq(prescriptions.patientId, id)).orderBy(asc(prescriptions.createdAt), asc(prescriptions.id)),
  ]);
  if (!found) return null;
  const { patient } = found;

  const now = new Date();
  const upcoming = visits.filter((visit) => visit.status === "scheduled" && visit.startsAt >= now);
  const past = visits.filter((visit) => !upcoming.includes(visit));
  const asked = insight?.treatments.length ? `Asked about ${insight.treatments.join(", ")}` : null;

  const history: HistoryEvent[] = [
    { key: "inquiry", at: chatted.first ?? patient.createdAt, type: "Inquiry", title: `First contact: ${sourceLabels[patient.source]}`, detail: join(asked, patient.concern && `Concern: ${patient.concern}`) },
    ...visits.flatMap((visit): HistoryEvent[] =>
      visit.callResult && visit.calledAt
        ? [{ key: `call-${visit.id}`, at: visit.calledAt, type: "Call", title: visit.callResult === "confirmed" ? "Appointment confirmed by phone" : "Called, no answer", person: visit.caller }]
        : [],
    ),
    ...past.map((visit): HistoryEvent => ({
      key: `visit-${visit.id}`,
      at: visit.startsAt,
      type: "Visit",
      title: `${visit.treatmentDone ?? visit.treatment ?? "Visit"}${visit.sessionNo ? `, session ${visit.sessionNo}` : ""}`,
      detail: visit.visitNotes,
      status: statusLabels[visit.status],
      person: visit.doctor,
    })),
    ...care.procedures.map((plan): HistoryEvent => ({
      key: `procedure-${plan.id}`,
      at: plan.createdAt,
      type: "Procedure",
      title: `${plan.name} planned`,
      detail: join(plan.price !== null && `Agreed price ${pkr(plan.price)}`, plan.notes),
      person: plan.doctor,
    })),
    ...rx.map((item): HistoryEvent => ({
      key: `prescription-${item.id}`,
      at: item.createdAt,
      type: "Prescription",
      title: item.medicines.map((medicine) => medicine.name).join(", ") || "Advice only",
      detail: join(item.procedure && `Procedure: ${item.procedure}`, item.diagnosis),
      person: item.doctor,
    })),
    ...care.payments.map((payment): HistoryEvent => ({
      key: `payment-${payment.id}`,
      at: payment.paidAt,
      type: "Payment",
      title: payment.procedure ?? "Consultation or other",
      detail: join(METHODS[payment.method], payment.note),
      person: payment.receiver,
      amount: payment.amount,
    })),
    ...noteRows.map((note): HistoryEvent => ({ key: `note-${note.id}`, at: note.createdAt, type: "Note", title: note.body, person: note.author })),
  ];
  history.sort((a, b) => a.at.getTime() - b.at.getTime());

  const came = visits.filter((visit) => visit.status === "visited" || visit.status === "arrived");
  return { patient, kind: found.kind, chatted, visits, upcoming, past, came, care, prescriptions: rx, notes: noteRows, insight, history };
}
export type PatientFile = NonNullable<Awaited<ReturnType<typeof loadPatientFile>>>;
