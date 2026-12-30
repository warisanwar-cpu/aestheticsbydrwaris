import { QuickForm } from "@/components/quick-form";
import { ArrowLeft, Banknote, CalendarDays, CalendarPlus, History as HistoryIcon, IdCard, MessagesSquare, NotebookPen, Pill, Printer, Syringe, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { and, eq } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { AppointmentList } from "@/components/appointment-list";
import { PaymentsSection, ProceduresSection } from "@/components/care";
import { AskForChat, ChatRequestList } from "@/components/chat-requests";
import { ChatThread } from "@/components/chat-thread";
import { History } from "@/components/history";
import { RecordTabs, TabLink } from "@/components/record-tabs";
import { PrescriptionsSection } from "@/components/prescriptions";
import { InquiryBadge } from "@/components/inquiry";
import { InsightCard } from "@/components/insight-card";
import { PatientFields } from "@/components/patient-fields";
import { KindBadge, Section, sourceLabels, StageBadge, StatTile, TravelBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { prescriptionDefaults } from "@/lib/prescription";
import { pkr } from "@/lib/money";
import { loadPatientFile } from "@/lib/patient-file";
import { formatPhone } from "@/lib/phone";
import { formatDateTime } from "@/lib/time";
import { getClinic } from "@/lib/settings";
import { canReadChat, isOpen, listChatRequests } from "@/lib/chat-access";
import { chatRequests } from "@/db/schema";
import { prescribes, readsChats } from "@/lib/roles";
import { listMedicines, listMessages } from "@/lib/queries";
import { addAppointment, addNote, markArrived, markFollowedUp, toggleClosed, updatePatient } from "../../actions";

export const metadata: Metadata = { title: "Client" };

export default async function PatientPage({ params }: PageProps<"/patients/[id]">) {
  const user = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) notFound();
  const chats = readsChats(user.role);
  const [file, canRead, clinic, medicineNames, requests] = await Promise.all([
    loadPatientFile(id),
    canReadChat(user, id),
    getClinic(),
    listMedicines(),
    listChatRequests(and(eq(chatRequests.patientId, id), chats ? isOpen() : eq(chatRequests.requestedBy, user.id)), 20),
  ]);
  const chat = canRead ? await listMessages(id) : [];
  if (!file) notFound();
  const { patient, visits, care, came } = file;
  const plans = care.procedures.filter((plan) => plan.status === "active");
  const sessions = visits.filter((visit) => visit.procedureId && visit.status !== "cancelled");
  const when = (date: Date | null | undefined) => (date ? formatDateTime(date) : "-");
  const times = [
    ["First contact", `${when(file.chatted.first ?? patient.createdAt)} (${sourceLabels[patient.source]})`],
    ["Client last wrote", when(file.chatted.lastClient)],
    ["AI last replied", when(file.chatted.lastAssistant)],
    ["Next appointment", when(file.upcoming[0]?.startsAt)],
  ];
  const closed = patient.stage === "closed";
  const canPrescribe = prescribes(user.role) && file.kind === "patient";
  const [backTo, backLabel] = file.kind === "patient" ? ["/patient-records", "All patients"] : ["/patients", "All clients"];

  return (
    <>
      <Link href={backTo} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft size={16} /> {backLabel}</Link>
      <section className="dark-panel relative mb-5 animate-reveal overflow-hidden rounded-3xl p-5 sm:p-7">
        <div aria-hidden className="absolute -top-24 -right-16 size-72 rounded-full bg-[radial-gradient(circle,rgb(239_88_36/0.55),transparent_65%)]" />
        <div className="relative flex flex-wrap items-center gap-4 sm:gap-5">
          <Avatar name={patient.name} seed={patient.phone} size="size-16 text-xl! ring-4 ring-white/20 sm:size-20 sm:text-2xl!" />
          <div className="min-w-0 flex-1 basis-56">
            <h1 className="text-2xl font-bold tracking-tight break-words sm:text-3xl">{patient.name ?? "No name yet"}</h1>
            <p className="mt-0.5 text-white/85 tabular-nums">{[formatPhone(patient.phone), patient.gender, patient.age && `${patient.age} years`, patient.city].filter(Boolean).join(" · ")}</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <KindBadge kind={file.kind} />
              <StageBadge stage={patient.stage} />
              <TravelBadge city={patient.city} />
              <InquiryBadge treatments={file.insight?.treatments ?? null} interest={file.insight?.interest} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-ink">
            {patient.stage !== "arrived" && (
              <QuickForm action={markArrived} done="Marked as at the clinic">
                <input type="hidden" name="id" value={id} />
                <button className="btn-primary">Client is here</button>
              </QuickForm>
            )}
            {canPrescribe && <TabLink className="btn-primary" to="new-prescription"><Pill size={16} /> Write prescription</TabLink>}
            <TabLink className="btn" to="book"><CalendarPlus size={16} /> Book appointment</TabLink>
            <Link className="btn" href={`/patients/${id}/print`}><Printer size={16} /> PDF or CSV</Link>
            <QuickForm action={toggleClosed} done={closed ? "Client reopened" : "Marked as not interested"}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="closed" value={String(!closed)} />
              <button className="btn">{closed ? "Reopen" : "Not interested"}</button>
            </QuickForm>
          </div>
        </div>
        <dl className="relative mt-5 grid grid-cols-1 gap-3 border-t border-white/15 pt-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
          {times.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-white/70">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {chats && patient.needsFollowUp && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-brand-500 bg-brand-50 px-4 py-3 text-sm">
          <p>This client is waiting for a reply from your team on {formatPhone(patient.phone)}.</p>
          <QuickForm action={markFollowedUp} done="Marked as done">
            <input type="hidden" name="id" value={id} />
            <button className="btn-primary">Mark as done</button>
          </QuickForm>
        </div>
      )}

      <datalist id="doctors">{clinic.doctors.map((name) => <option key={name} value={name} />)}</datalist>
      <RecordTabs
        tabs={[
          {
            key: "overview",
            tone: "tone-gold",
            label: "Overview",
            icon: <IdCard size={16} aria-hidden />,
            content: (
              <>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Visits" value={came.length} icon={CalendarDays} tone="green" />
        <StatTile label="Sessions done" value={`${sessions.filter((visit) => visit.status === "visited").length} of ${sessions.length}`} icon={Syringe} tone="violet" />
        <StatTile label="Total paid" value={pkr(care.received)} icon={Banknote} tone="blue" />
        <StatTile label="Balance due" value={pkr(care.due)} icon={Wallet} tone={care.due ? "orange" : "grey"} />
      </div>
                <div className="grid items-start gap-6 lg:grid-cols-2">
          <Section title="Details" icon={IdCard} tone="gold">
            <div className="p-4">
              <ActionForm action={updatePatient.bind(null, id)} submit="Save details" keep>
                <PatientFields patient={patient} />
              </ActionForm>
            </div>
          </Section>
                  <div className="min-w-0 space-y-6">
          <Section title="Notes" icon={NotebookPen} tone="grey">
            <div className="p-4">
              <ActionForm action={addNote.bind(null, id)} submit="Save note">
                <textarea className="input" name="body" rows={3} aria-label="New note" placeholder="Write a note about this client" required />
              </ActionForm>
              <p className="mt-3 text-sm text-muted">Saved notes appear in the full history.</p>
            </div>
          </Section>
          <Section title="Full history" icon={HistoryIcon} tone="green">
            <History events={file.history} />
          </Section>
                  </div>
                </div>
              </>
            ),
          },
          {
            key: "prescriptions",
            tone: "tone-orange",
            label: "Prescriptions",
            icon: <Pill size={16} aria-hidden />,
            count: file.prescriptions.length,
            places: ["new-prescription"],
            content: (
          <PrescriptionsSection
            patientId={id}
            patientName={patient.name ?? formatPhone(patient.phone)}
            prescriptions={file.prescriptions}
            medicineNames={medicineNames}
            procedures={[...new Set([...care.procedures.map((plan) => plan.name), ...visits.flatMap((visit) => [visit.treatmentDone, visit.treatment])].filter((name) => name !== null))]}
            defaults={prescriptionDefaults(visits, patient.treatment)}
            medicalHistory={patient.medicalHistory}
            doctor={user.role === "doctor" ? user.name : (clinic.doctors[0] ?? "")}
            isPatient={file.kind === "patient"}
            canWrite={prescribes(user.role)}
            isAdmin={user.role === "admin"}
          />
            ),
          },
          {
            key: "appointments",
            tone: "tone-blue",
            label: "Appointments",
            icon: <CalendarDays size={16} aria-hidden />,
            count: visits.length,
            places: ["book"],
            content: (
          <Section title="Appointments" icon={CalendarDays} tone="blue">
            <AppointmentList rows={visits.toReversed()} showDate empty="No appointments yet." />
            <div id="book" className="scroll-mt-36 border-t border-line p-4">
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
                {plans.length > 0 && (
                  <div>
                    <label className="label" htmlFor="visitProcedure">Extra session of a procedure</label>
                    <select className="input" id="visitProcedure" name="procedureId">
                      <option value="">No</option>
                      {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                    </select>
                  </div>
                )}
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
            ),
          },
          {
            key: "treatment",
            tone: "tone-violet",
            label: "Treatment and payments",
            icon: <Syringe size={16} aria-hidden />,
            count: care.procedures.length,
            content: (
              <div className="grid items-start gap-6 lg:grid-cols-2">
          <ProceduresSection patientId={id} care={care} visits={visits} hasVisited={came.length > 0} />
          <PaymentsSection patientId={id} care={care} isAdmin={user.role === "admin"} />
              </div>
            ),
          },
          {
            key: "chat",
            tone: "tone-green",
            label: "WhatsApp chat",
            icon: <MessagesSquare size={16} aria-hidden />,
            // Doctors waiting for this chat.
            count: chats ? requests.filter((request) => request.status === "pending").length : 0,
            content: (
          <Section title="WhatsApp chat" icon={MessagesSquare} tone="green">
            {chats && requests.length > 0 && <div className="border-b border-line"><ChatRequestList rows={requests} canAnswer showClient={false} /></div>}
            {canRead ? (
              <>
                <InsightCard patientId={id} className="border-b border-line" />
                <ChatThread messages={chat} className="max-h-[44rem]" />
              </>
            ) : (
              <AskForChat patientId={id} last={requests[0]} />
            )}
          </Section>
            ),
          },
        ]}
      />
    </>
  );
}
