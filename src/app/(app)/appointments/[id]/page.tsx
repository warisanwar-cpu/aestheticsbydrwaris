import { eq } from "drizzle-orm";
import { Banknote, ClipboardPen, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PaymentForm, PaymentList } from "@/components/care";
import { CallBadge, PageHeader, Section, StatusBadge, statusLabels, TravelBadge } from "@/components/ui";
import { appointments, type AppointmentStatus } from "@/db/schema";
import { getClinic } from "@/lib/settings";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { listAppointments, loadCare } from "@/lib/queries";
import { formatDateTime, toClinicInput } from "@/lib/time";
import { saveVisit } from "../../actions";

export const metadata: Metadata = { title: "Visit" };

export default async function VisitPage({ params }: PageProps<"/appointments/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const [visit] = await listAppointments(eq(appointments.id, Number(id)));
  if (!visit) notFound();
  const clinic = await getClinic();
  const care = visit.patientId ? await loadCare(visit.patientId) : null;
  const fromCalendar = visit.googleEventId !== null;

  return (
    <>
      <PageHeader title={visit.bookedName}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={visit.status} />
          <CallBadge visit={visit} />
          <TravelBadge city={visit.city} />
          {visit.phone && <a href={`tel:+${visit.phone}`} className="btn"><Phone size={16} /> Call</a>}
          {visit.patientId && <Link href={`/patients/${visit.patientId}`} className="btn">Client page</Link>}
        </div>
      </PageHeader>
      <div className="max-w-3xl space-y-6">
        <Section title="Visit details" icon={ClipboardPen} tone="blue">
          <div className="p-4">
            <p className="mb-4 text-sm text-muted">
              {formatDateTime(visit.startsAt)} · {formatPhone(visit.phone)}
              {visit.treatment && ` · ${visit.treatment}`}
              {visit.sessionNo && ` · Session ${visit.sessionNo}`}
              {fromCalendar && ". Booked in Google Calendar: change the time there."}
            </p>
            <p className="mb-4 flex items-center gap-1.5 text-sm font-medium"><MapPin size={15} aria-hidden className="shrink-0 text-brand-600" /> <a href={clinic.mapUrl || undefined} target="_blank" rel="noreferrer" className="hover:underline">Visit at the clinic: {clinic.address}</a></p>
            {visit.notes && <p className="mb-4 rounded-2xl bg-ink/5 px-4 py-2.5 text-sm break-words">{visit.notes}</p>}
            <ActionForm action={saveVisit.bind(null, visit.id)} submit="Save visit" keep>
              <div className="grid gap-4 sm:grid-cols-2">
                {!fromCalendar && (
                  <div>
                    <label className="label" htmlFor="startsAt">Date and time</label>
                    <input className="input" id="startsAt" name="startsAt" type="datetime-local" defaultValue={toClinicInput(visit.startsAt)} required />
                  </div>
                )}
                <div>
                  <label className="label" htmlFor="status">Status</label>
                  <select className="input" id="status" name="status" defaultValue={visit.status}>
                    {(Object.keys(statusLabels) as AppointmentStatus[]).map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="callResult">Confirmation call</label>
                  <select className="input" id="callResult" name="callResult" defaultValue={visit.callResult ?? ""}>
                    <option value="">Not called</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="no_answer">No answer</option>
                  </select>
                  {visit.callResult && visit.calledAt && (
                    <p className="mt-1 text-xs text-muted">{formatDateTime(visit.calledAt)}{visit.caller && ` by ${visit.caller}`}</p>
                  )}
                </div>
                <div>
                  <label className="label" htmlFor="doctor">Seen by</label>
                  <input className="input" id="doctor" name="doctor" list="doctors" defaultValue={visit.doctor ?? ""} />
                  <datalist id="doctors">{clinic.doctors.map((name) => <option key={name} value={name} />)}</datalist>
                </div>
                <div>
                  <label className="label" htmlFor="treatmentDone">Treatment done</label>
                  <input className="input" id="treatmentDone" name="treatmentDone" defaultValue={visit.treatmentDone ?? ""} />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="visitNotes">Doctor&apos;s notes</label>
                <textarea className="input" id="visitNotes" name="visitNotes" rows={4} defaultValue={visit.visitNotes ?? ""} />
              </div>
            </ActionForm>
          </div>
        </Section>
        {care && visit.patientId && (
          <Section title="Payments for this visit" icon={Banknote} tone="gold">
            <PaymentList payments={care.payments.filter((payment) => payment.appointmentId === visit.id)} isAdmin={user.role === "admin"} />
            <div className="border-t border-line p-4">
              <PaymentForm patientId={visit.patientId} visitId={visit.id} procedureId={visit.procedureId} plans={care.procedures} />
            </div>
          </Section>
        )}
      </div>
    </>
  );
}
