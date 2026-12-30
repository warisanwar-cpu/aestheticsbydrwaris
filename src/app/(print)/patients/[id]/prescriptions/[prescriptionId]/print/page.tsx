import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { patients, prescriptions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { getClinic } from "@/lib/settings";
import { formatDate } from "@/lib/time";

// The browser suggests this as the PDF's file name.
export const metadata: Metadata = { title: { absolute: "Prescription - Dr. Waris Anwar Aesthetics" } };

export default async function PrescriptionPrintPage({ params }: PageProps<"/patients/[id]/prescriptions/[prescriptionId]/print">) {
  await requireUser();
  const { id, prescriptionId } = await params;
  if (![id, prescriptionId].every((value) => /^\d{1,9}$/.test(value))) notFound();
  const [row] = await db()
    .select({ patient: patients, rx: prescriptions })
    .from(prescriptions)
    .innerJoin(patients, eq(patients.id, prescriptions.patientId))
    .where(and(eq(prescriptions.id, Number(prescriptionId)), eq(patients.id, Number(id))));
  if (!row) notFound();
  const { patient, rx } = row;
  const clinic = await getClinic();
  const facts = [
    ["Patient", patient.name ?? "-"],
    ["Age and gender", [patient.age && `${patient.age} years`, patient.gender].filter(Boolean).join(", ") || "-"],
    ["Phone", formatPhone(patient.phone)],
    ["Date", formatDate(rx.createdAt)],
  ];
  return (
    <div className="mx-auto max-w-[820px] p-4 print:max-w-none print:p-0">
      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3 print:hidden">
        <Link href={`/patients/${id}`} className="btn">Back</Link>
        <PrintButton />
      </div>
      <main className="flex min-h-[60rem] flex-col rounded-3xl bg-white p-4 shadow-lg sm:p-8 print:min-h-[260mm] print:rounded-none print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b-4 border-brand-500 pb-4">
          <Image src="/logo.webp" alt={clinic.name} width={350} height={86} priority unoptimized className="h-auto w-60" />
          <div className="text-right text-sm">
            <p className="text-lg font-bold">{rx.doctor}</p>
            <p className="text-muted">Prescription No. {rx.id}</p>
          </div>
        </header>
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2 rounded-2xl bg-brand-50 p-4 text-sm sm:grid-cols-4 print:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-semibold break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {rx.diagnosis && <p className="mt-5 text-sm" dir="auto"><span className="text-muted">Diagnosis:</span> <strong>{rx.diagnosis}</strong></p>}
        {rx.medicines.length > 0 && (
          <>
            <p aria-hidden className="mt-5 text-4xl font-bold text-brand-600">℞</p>
            <ol className="mt-2 divide-y divide-line border-y border-line">
              {rx.medicines.map((medicine, i) => (
                <li key={i} className="flex break-inside-avoid gap-4 py-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="font-bold break-words" dir="auto">{medicine.name}</p>
                    <p className="text-sm break-words">{[medicine.dose, medicine.frequency, medicine.duration].filter(Boolean).join(" · ")}</p>
                    {medicine.instructions && <p className="text-sm break-words text-muted" dir="auto">{medicine.instructions}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
        {rx.advice && (
          <section className="mt-6 break-inside-avoid">
            <h2 className="mb-1.5 border-l-4 border-brand-500 pl-2 font-bold">Advice</h2>
            <p className="text-sm break-words whitespace-pre-wrap" dir="auto">{rx.advice}</p>
          </section>
        )}
        {rx.nextVisit && <p className="mt-6 text-sm">Come back on <strong>{formatDate(new Date(`${rx.nextVisit}T12:00:00+05:00`))}</strong></p>}
        <div className="mt-auto break-inside-avoid pt-16">
          <p className="ml-auto w-60 border-t border-ink pt-1.5 text-center text-sm">{rx.doctor}<span className="block text-xs text-muted">Signature and stamp</span></p>
          <footer className="mt-8 border-t border-line pt-3 text-center text-xs text-muted">{[clinic.name, clinic.address, clinic.phone].filter(Boolean).join(" · ")}</footer>
        </div>
      </main>
    </div>
  );
}
