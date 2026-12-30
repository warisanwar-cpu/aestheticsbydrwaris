import { CalendarDays, ClipboardPlus, FileDown, Pencil, Pill, Printer, Trash2, TriangleAlert } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { addPrescription, deletePrescription, savePrescription } from "@/app/(app)/actions";
import type { ComingVisit, Medicine, Prescription } from "@/db/schema";
import type { PrescriptionDefaults } from "@/lib/prescription";
import { clinicDay, dayText, formatDate, formatDateTime } from "@/lib/time";
import { ActionForm } from "./action-form";
import { MedicineRows } from "./medicine-rows";
import { Empty, Section } from "./ui";

const FREQUENCIES = ["Once a day", "Twice a day", "Three times a day", "Four times a day", "Every night", "Every other day", "Once a week", "When needed"];

/** "1 tablet · Twice a day · From Wed, 30 Dec 2026 · 7 days · After food" */
export const howToTake = (medicine: Medicine) =>
  [medicine.dose, medicine.frequency, medicine.start && `From ${dayText(medicine.start)}`, medicine.duration, medicine.instructions].filter(Boolean).join(" · ");

const Visits = ({ visits }: { visits: ComingVisit[] }) => (
  <ul className="flex flex-wrap gap-2">
    {visits.map((visit) => (
      <li key={visit.at} className="flex items-center gap-1.5 rounded-full border border-brand-500/40 bg-white px-3 py-1 text-xs font-semibold text-brand-700">
        <CalendarDays size={13} aria-hidden /> {formatDate(new Date(visit.at))}{visit.treatment && `, ${visit.treatment}`}
      </li>
    ))}
  </ul>
);

function Fields({ prescription, defaults, doctor, medicalHistory }: { prescription?: Prescription; defaults?: PrescriptionDefaults; doctor: string; medicalHistory: string | null }) {
  const id = prescription ? `rx${prescription.id}` : "rx-new";
  const visits = prescription ? prescription.comingVisits : (defaults?.comingVisits ?? []);
  return (
    <>
      {medicalHistory && (
        <p className="flex gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          <TriangleAlert size={17} aria-hidden className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words whitespace-pre-wrap"><strong>Medical history:</strong> {medicalHistory}</span>
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${id}-doctor`}>Doctor</label>
          <input className="input" id={`${id}-doctor`} name="doctor" list="doctors" defaultValue={prescription?.doctor ?? doctor} required />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-procedure`}>Procedure</label>
          <input className="input" id={`${id}-procedure`} name="procedure" list="rx-procedures" dir="auto" defaultValue={prescription ? (prescription.procedure ?? "") : defaults?.procedure} />
          {defaults?.procedure && <p className="mt-1.5 text-sm text-muted">Filled in from the appointment or the details. You can change it.</p>}
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor={`${id}-diagnosis`}>Diagnosis</label>
          <input className="input" id={`${id}-diagnosis`} name="diagnosis" dir="auto" defaultValue={prescription?.diagnosis ?? ""} />
        </div>
      </div>
      <MedicineRows medicines={prescription?.medicines} today={clinicDay()} />
      <div>
        <label className="label" htmlFor={`${id}-advice`}>Advice for the patient</label>
        <textarea className="input" id={`${id}-advice`} name="advice" rows={3} dir="auto" defaultValue={prescription?.advice ?? ""} />
      </div>
      <div className="space-y-3 rounded-2xl border border-brand-500/30 bg-brand-50 p-3">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label font-semibold" htmlFor={`${id}-first`}>First visit date</label>
            <input className="input" id={`${id}-first`} name="firstVisit" type="date" defaultValue={prescription ? (prescription.firstVisit ?? "") : defaults?.firstVisit} />
          </div>
          <div>
            <label className="label font-semibold" htmlFor={`${id}-next`}>Next visit date</label>
            <input className="input" id={`${id}-next`} name="nextVisit" type="date" defaultValue={prescription ? (prescription.nextVisit ?? "") : defaults?.nextVisit} />
          </div>
        </div>
        <p className="text-sm text-muted">{defaults?.firstVisit ? "Filled in from the bookings. You can change them; that does not move an appointment." : "Changing a date here does not move an appointment."}</p>
        {visits.length > 0 && (
          <div>
            <p className="mb-1.5 text-sm font-semibold">Booked visits, also printed</p>
            <Visits visits={visits} />
          </div>
        )}
      </div>
    </>
  );
}

export function PrescriptionsSection({
  patientId,
  patientName,
  prescriptions,
  medicineNames,
  procedures,
  defaults,
  medicalHistory,
  doctor,
  isPatient,
  canWrite,
  isAdmin,
}: {
  patientId: number;
  patientName: string;
  prescriptions: Prescription[];
  medicineNames: string[];
  procedures: string[];
  defaults: PrescriptionDefaults;
  medicalHistory: string | null;
  doctor: string;
  isPatient: boolean;
  canWrite: boolean;
  isAdmin: boolean;
}) {
  return (
    <Section title="Prescriptions" icon={Pill} tone="orange" aside={prescriptions.length > 0 && <strong className="tabular-nums">{prescriptions.length}</strong>}>
      <datalist id="medicines">{medicineNames.map((name) => <option key={name} value={name} />)}</datalist>
      <datalist id="rx-procedures">{procedures.map((name) => <option key={name} value={name} />)}</datalist>
      <datalist id="frequencies">{FREQUENCIES.map((name) => <option key={name} value={name} />)}</datalist>
      {canWrite && isPatient && (
        // A new key after each save closes the form and starts again.
        <details id="new-prescription" key={prescriptions.at(-1)?.id ?? 0} className="scroll-mt-36 border-b border-line p-4">
          <summary className="btn-primary"><ClipboardPlus size={17} aria-hidden /> Add a prescription</summary>
          <div className="mt-4 overflow-hidden rounded-3xl border border-brand-500/40 bg-white">
            <div className="tone-solid tone-orange flex flex-wrap items-center justify-between gap-3 p-3 sm:px-5">
              <span className="rounded-2xl bg-white px-3 py-2"><Image src="/logo.webp" alt="" width={350} height={86} unoptimized className="h-auto w-40" /></span>
              <p className="min-w-0 text-right"><span className="block text-lg font-bold">New prescription</span><span className="block text-sm break-words">{patientName}</span></p>
            </div>
            <ActionForm action={addPrescription.bind(null, patientId)} submit="Save prescription" className="space-y-4 p-4 sm:p-5">
              <Fields defaults={defaults} doctor={doctor} medicalHistory={medicalHistory} />
            </ActionForm>
          </div>
        </details>
      )}
      {!prescriptions.length && <Empty>{isPatient ? "No prescriptions yet." : "Prescriptions can be added once an appointment is booked."}</Empty>}
      <ul className="space-y-4 p-4 empty:hidden">
        {prescriptions.toReversed().map((prescription) => (
          <li key={prescription.id} className="overflow-hidden rounded-3xl border border-brand-500/40 bg-white">
            <div className="tone-solid tone-orange flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-2xl font-bold text-brand-600">℞</span>
                <div className="min-w-0">
                  <p className="font-semibold tabular-nums">{formatDateTime(prescription.createdAt)}</p>
                  <p className="text-sm break-words">{prescription.doctor}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/patients/${patientId}/prescriptions/${prescription.id}/print?save=1`} className="btn btn-sm"><FileDown size={14} /> Export PDF</Link>
                <Link href={`/patients/${patientId}/prescriptions/${prescription.id}/print`} className="btn btn-sm"><Printer size={14} /> View and print</Link>
              </div>
            </div>
            <div className="space-y-3 p-4 text-sm">
              {prescription.procedure && <p className="break-words" dir="auto"><span className="text-muted">Procedure:</span> <strong>{prescription.procedure}</strong></p>}
              {prescription.diagnosis && <p className="break-words" dir="auto"><span className="text-muted">Diagnosis:</span> <strong>{prescription.diagnosis}</strong></p>}
              {prescription.medicines.length > 0 && (
                <ol className="space-y-1.5">
                  {prescription.medicines.map((medicine, i) => (
                    <li key={i} className="rounded-xl border-l-4 border-brand-500 bg-brand-50 px-3 py-2">
                      <strong className="break-words">{i + 1}. {medicine.name}</strong>
                      {howToTake(medicine) && <span className="block break-words text-muted">{howToTake(medicine)}</span>}
                    </li>
                  ))}
                </ol>
              )}
              {prescription.advice && <p className="break-words whitespace-pre-wrap" dir="auto">{prescription.advice}</p>}
              {(prescription.firstVisit || prescription.nextVisit) && (
                <p className="flex flex-wrap gap-x-6 gap-y-1 font-semibold text-brand-700">
                  {prescription.firstVisit && <span>First visit: {dayText(prescription.firstVisit)}</span>}
                  {prescription.nextVisit && <span>Next visit: {dayText(prescription.nextVisit)}</span>}
                </p>
              )}
              {prescription.comingVisits.length > 0 && <Visits visits={prescription.comingVisits} />}
              <div className="flex flex-wrap gap-2 empty:hidden">
                {canWrite && (
                  <details className="open:basis-full">
                    <summary className="btn btn-sm"><Pencil size={13} aria-hidden /> Edit prescription</summary>
                    <ActionForm action={savePrescription.bind(null, prescription.id)} submit="Save prescription" className="mt-3 space-y-4" keep>
                      <Fields prescription={prescription} doctor={doctor} medicalHistory={medicalHistory} />
                    </ActionForm>
                  </details>
                )}
                {isAdmin && (
                  <details>
                    <summary className="btn btn-sm"><Trash2 size={13} aria-hidden /> Delete</summary>
                    <form action={deletePrescription} className="mt-2">
                      <input type="hidden" name="id" value={prescription.id} />
                      <button className="btn btn-sm">Yes, delete</button>
                    </form>
                  </details>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
