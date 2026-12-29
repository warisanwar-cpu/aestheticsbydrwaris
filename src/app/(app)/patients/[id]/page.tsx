import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AppointmentList } from "@/components/appointment-list";
import { PatientFields } from "@/components/patient-fields";
import { Empty, PageHeader, Section, StageBadge } from "@/components/ui";
import { db } from "@/db";
import { appointments, messages, notes, patients, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { listAppointments } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";
import { addAppointment, addNote, markFollowedUp, toggleClosed, updatePatient } from "../../actions";

export const metadata: Metadata = { title: "Patient" };
const CHAT_LIMIT = 200;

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
    db().select().from(messages).where(eq(messages.patientId, id)).orderBy(desc(messages.sentAt), desc(messages.id)).limit(CHAT_LIMIT),
  ]);
  const closed = patient.stage === "closed";

  return (
    <>
      <PageHeader title={patient.name ?? "No name yet"}>
        <div className="flex flex-wrap items-center gap-2">
          <StageBadge stage={patient.stage} />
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
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-500 bg-brand-50 px-4 py-3 text-sm">
          <p>This patient is waiting for a reply from your team on {formatPhone(patient.phone)}.</p>
          <form action={markFollowedUp}>
            <input type="hidden" name="id" value={id} />
            <button className="btn-primary">Mark as done</button>
          </form>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Section title="Details">
            <div className="p-4">
              <ActionForm action={updatePatient.bind(null, id)} submit="Save details">
                <PatientFields patient={patient} />
              </ActionForm>
            </div>
          </Section>

          <Section title="Appointments">
            <AppointmentList rows={visits} showDate empty="No appointments yet." />
            <div className="border-t border-stone-200 p-4">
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
                <p className="text-sm text-stone-600">
                  Add it to Google Calendar too. The WhatsApp assistant only sees the calendar and could give this slot to someone else.
                </p>
              </ActionForm>
            </div>
          </Section>

          <Section title="Notes">
            <div className="p-4">
              <ActionForm action={addNote.bind(null, id)} submit="Save note">
                <textarea className="input" name="body" rows={3} aria-label="New note" placeholder="Write a note about this patient" required />
              </ActionForm>
            </div>
            <ul className="divide-y divide-stone-200">
              {noteRows.map((note) => (
                <li key={note.id} className="px-4 py-3 text-sm">
                  <p className="break-words whitespace-pre-wrap">{note.body}</p>
                  <p className="mt-1 text-xs text-stone-600">{note.author ?? "Removed user"} · {formatDateTime(note.createdAt)}</p>
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <Section title="WhatsApp chat">
          {chat.length === 0 && <Empty>No WhatsApp messages from this number.</Empty>}
          {/* Rows are newest first; column-reverse opens the chat at the latest message. */}
          <ul className="flex max-h-[44rem] flex-col-reverse gap-2 overflow-y-auto p-4 empty:hidden">
            {chat.map((message) => (
              <li
                key={message.id}
                className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                  message.direction === "in" ? "self-start bg-stone-100" : "self-end bg-brand-50"
                }`}
              >
                <p className="break-words whitespace-pre-wrap">{message.body}</p>
                <p className="mt-1 text-xs text-stone-600">
                  {message.direction === "in" ? "Patient" : "Assistant"} · {formatDateTime(message.sentAt)}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  );
}
