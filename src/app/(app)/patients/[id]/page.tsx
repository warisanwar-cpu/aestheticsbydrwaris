import { desc, eq } from "drizzle-orm";
import { CalendarDays, IdCard, MessagesSquare, NotebookPen } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AppointmentList } from "@/components/appointment-list";
import { ChatThread } from "@/components/chat-thread";
import { InsightCard } from "@/components/insight-card";
import { PatientFields } from "@/components/patient-fields";
import { PageHeader, Section, sourceLabels, StageBadge } from "@/components/ui";
import { db } from "@/db";
import { appointments, notes, patients, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { listAppointments, listMessages } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";
import { addAppointment, addNote, markArrived, markFollowedUp, toggleClosed, updatePatient } from "../../actions";

export const metadata: Metadata = { title: "Patient" };

export default async function PatientPage({ params }: PageProps<"/patients/[id]">) {
  await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) notFound();
  const [patient] = await db().select().from(patients).where(eq(patients.id, id));
  if (!patient) notFound();

  const [visits, noteRows, chat] = await Promise.all([
    listAppointments(eq(appointments.patientId, id), "desc"),
    db()
      .select({ id: notes.id, body: notes.body, createdAt: notes.createdAt, author: users.name })
      .from(notes)
      .leftJoin(users, eq(users.id, notes.authorId))
      .where(eq(notes.patientId, id))
      .orderBy(desc(notes.createdAt)),
    listMessages(id),
  ]);
  const closed = patient.stage === "closed";

  return (
    <>
      <PageHeader title={patient.name ?? "No name yet"}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">{sourceLabels[patient.source]}</span>
          <StageBadge stage={patient.stage} />
          {patient.stage !== "arrived" && (
            <form action={markArrived}>
              <input type="hidden" name="id" value={id} />
              <button className="btn">Patient is here</button>
            </form>
          )}
          {patient.phone && (
            <a className="btn" href={`https://wa.me/${patient.phone}`} target="_blank" rel="noreferrer">Open WhatsApp</a>
          )}
          <form action={toggleClosed}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="closed" value={String(!closed)} />
            <button className="btn">{closed ? "Reopen" : "Not interested"}</button>
          </form>
        </div>
      </PageHeader>

      {patient.needsFollowUp && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-brand-500 bg-brand-50 px-4 py-3 text-sm">
          <p>This patient is waiting for a reply from your team on {formatPhone(patient.phone)}.</p>
          <form action={markFollowedUp}>
            <input type="hidden" name="id" value={id} />
            <button className="btn-primary">Mark as done</button>
          </form>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Section title="Details" icon={IdCard} tone="gold">
            <div className="p-4">
              <ActionForm action={updatePatient.bind(null, id)} submit="Save details" keep>
                <PatientFields patient={patient} />
              </ActionForm>
            </div>
          </Section>

          <Section title="Appointments" icon={CalendarDays} tone="blue">
            <AppointmentList rows={visits} showDate empty="No appointments yet." />
            <div id="book" className="scroll-mt-4 border-t border-line p-4">
              <ActionForm action={addAppointment.bind(null, id)} submit="Add appointment">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="startsAt">Date and time</label>
                    <input className="input" id="startsAt" name="startsAt" type="datetime-local" required />
                  </div>
                  <div>
                    <label className="label" htmlFor="visitTreatment">Treatment</label>
                    <input className="input" id="visitTreatment" name="treatment" placeholder={patient.treatment ?? ""} />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" name="visited" className="size-4 accent-brand-600" />
                  This visit already happened
                </label>
                <p className="text-sm text-muted">
                  For a future visit, add it to Google Calendar too: the WhatsApp assistant only sees the calendar and could give this slot to someone else.
                </p>
              </ActionForm>
            </div>
          </Section>

          <Section title="Notes" icon={NotebookPen} tone="green">
            <div className="p-4">
              <ActionForm action={addNote.bind(null, id)} submit="Save note">
                <textarea className="input" name="body" rows={3} aria-label="New note" placeholder="Write a note about this patient" required />
              </ActionForm>
            </div>
            <ul className="divide-y divide-line">
              {noteRows.map((note) => (
                <li key={note.id} className="px-4 py-3 text-sm">
                  <p className="break-words whitespace-pre-wrap">{note.body}</p>
                  <p className="mt-1 text-xs text-muted">{note.author ?? "Removed user"} · {formatDateTime(note.createdAt)}</p>
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <Section title="WhatsApp chat" icon={MessagesSquare}>
          <InsightCard patientId={id} />
          <ChatThread messages={chat} className="max-h-[44rem]" />
        </Section>
      </div>
    </>
  );
}
