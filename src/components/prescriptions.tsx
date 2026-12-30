import { FileDown, Pill, Printer, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { addPrescription, deletePrescription, savePrescription } from "@/app/(app)/actions";
import type { Medicine, Prescription } from "@/db/schema";
import { formatDate, formatDateTime } from "@/lib/time";
import { ActionForm } from "./action-form";
import { MedicineRows } from "./medicine-rows";
import { Empty, Section } from "./ui";

const FREQUENCIES = ["Once a day", "Twice a day", "Three times a day", "Four times a day", "Every night", "Every other day", "Once a week", "When needed"];

/** "1 tablet · Twice a day · 7 days · After food" */
export const howToTake = (medicine: Medicine) => [medicine.dose, medicine.frequency, medicine.duration, medicine.instructions].filter(Boolean).join(" · ");

type Defaults = { procedure: string; nextVisit: string };

function Fields({ prescription, defaults, doctor, medicalHistory }: { prescription?: Prescription; defaults?: Defaults; doctor: string; medicalHistory: string | null }) {
  const id = prescription ? `rx${prescription.id}` : "rx-new";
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
          {defaults?.procedure && <p className="mt-1.5 text-sm text-muted">Filled in from the appointment.</p>}
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor={`${id}-diagnosis`}>Diagnosis</label>
          <input className="input" id={`${id}-diagnosis`} name="diagnosis" dir="auto" defaultValue={prescription?.diagnosis ?? ""} />
        </div>
      </div>
      <MedicineRows medicines={prescription?.medicines} />
      <div>
        <label className="label" htmlFor={`${id}-advice`}>Advice for the patient</label>
        <textarea className="input" id={`${id}-advice`} name="advice" rows={3} dir="auto" defaultValue={prescription?.advice ?? ""} />
      </div>
      <div>
        <label className="label" htmlFor={`${id}-next`}>Next visit date</label>
        <input className="input sm:max-w-56" id={`${id}-next`} name="nextVisit" type="date" defaultValue={prescription ? (prescription.nextVisit ?? "") : defaults?.nextVisit} />
        <p className="mt-1.5 text-sm text-muted">{defaults?.nextVisit ? "Filled in from the next appointment. Changing it here does not move the appointment." : "Only printed on the prescription. Add the appointment separately."}</p>
      </div>
    </>
  );
}

export function PrescriptionsSection({
  patientId,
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
  prescriptions: Prescription[];
  medicineNames: string[];
  procedures: string[];
  defaults: Defaults;
  medicalHistory: string | null;
  doctor: string;
  isPatient: boolean;
  canWrite: boolean;
  isAdmin: boolean;
}) {
  return (
    <Section title="Prescriptions" icon={Pill} tone="green" aside={prescriptions.length > 0 && <strong className="tabular-nums">{prescriptions.length}</strong>}>
      <datalist id="medicines">{medicineNames.map((name) => <option key={name} value={name} />)}</datalist>
      <datalist id="rx-procedures">{procedures.map((name) => <option key={name} value={name} />)}</datalist>
      <datalist id="frequencies">{FREQUENCIES.map((name) => <option key={name} value={name} />)}</datalist>
      {!prescriptions.length && <Empty>{isPatient ? "No prescriptions yet." : "Prescriptions can be added once an appointment is booked."}</Empty>}
      <ul className="divide-y divide-line">
        {prescriptions.toReversed().map((prescription) => (
          <li key={prescription.id} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold tabular-nums">{formatDateTime(prescription.createdAt)}</p>
                <p className="text-sm break-words text-muted">{[prescription.doctor, prescription.diagnosis].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/patients/${patientId}/prescriptions/${prescription.id}/print?save=1`} className="btn btn-sm"><FileDown size={14} /> Export PDF</Link>
                <Link href={`/patients/${patientId}/prescriptions/${prescription.id}/print`} className="btn btn-sm"><Printer size={14} /> View and print</Link>
              </div>
            </div>
            {prescription.procedure && <p className="mt-2 text-sm break-words" dir="auto"><span className="text-muted">Procedure:</span> <strong>{prescription.procedure}</strong></p>}
            {prescription.medicines.length > 0 && (
              <ol className="mt-3 space-y-1.5">
                {prescription.medicines.map((medicine, i) => (
                  <li key={i} className="tone-soft tone-green rounded-xl px-3 py-2 text-sm">
                    <strong className="break-words">{i + 1}. {medicine.name}</strong>
                    {howToTake(medicine) && <span className="block break-words text-muted">{howToTake(medicine)}</span>}
                  </li>
                ))}
              </ol>
            )}
            {prescription.advice && <p className="mt-2 text-sm break-words whitespace-pre-wrap">{prescription.advice}</p>}
            {prescription.nextVisit && <p className="mt-2 text-sm font-medium">Next visit: {formatDate(new Date(`${prescription.nextVisit}T12:00:00+05:00`))}</p>}
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {canWrite && (
                <details className="open:basis-full">
                  <summary className="text-muted">Edit prescription</summary>
                  <ActionForm action={savePrescription.bind(null, prescription.id)} submit="Save prescription" className="mt-3 space-y-4" keep>
                    <Fields prescription={prescription} doctor={doctor} medicalHistory={medicalHistory} />
                  </ActionForm>
                </details>
              )}
              {isAdmin && (
                <details>
                  <summary className="text-muted">Delete</summary>
                  <form action={deletePrescription} className="mt-1">
                    <input type="hidden" name="id" value={prescription.id} />
                    <button className="btn btn-sm">Yes, delete</button>
                  </form>
                </details>
              )}
            </div>
          </li>
        ))}
      </ul>
      {canWrite && isPatient && (
        // A new key after each save starts again with one empty medicine.
        <details id="new-prescription" key={prescriptions.at(-1)?.id ?? 0} className="scroll-mt-36 border-t border-line p-4">
          <summary className="font-semibold">Add a prescription</summary>
          <ActionForm action={addPrescription.bind(null, patientId)} submit="Add prescription" className="mt-4 space-y-4">
            <Fields defaults={defaults} doctor={doctor} medicalHistory={medicalHistory} />
          </ActionForm>
        </details>
      )}
    </Section>
  );
}
