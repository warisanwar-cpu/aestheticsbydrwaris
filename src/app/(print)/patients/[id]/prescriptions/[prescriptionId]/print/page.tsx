import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { patients, prescriptions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { visitsOf } from "@/lib/prescription";
import { getClinic } from "@/lib/settings";
import { dayText, formatDate } from "@/lib/time";

type Props = PageProps<"/patients/[id]/prescriptions/[prescriptionId]/print">;

const load = cache(async (id: string, prescriptionId: string) => {
  await requireUser();
  if (![id, prescriptionId].every((value) => /^\d{1,9}$/.test(value))) return null;
  const [row] = await db()
    .select({ patient: patients, rx: prescriptions })
    .from(prescriptions)
    .innerJoin(patients, eq(patients.id, prescriptions.patientId))
    .where(and(eq(prescriptions.id, Number(prescriptionId)), eq(patients.id, Number(id))));
  return row ?? null;
});

/** The browser suggests the title as the PDF's file name. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, prescriptionId } = await params;
  const row = await load(id, prescriptionId);
  return { title: { absolute: ["Prescription", row?.rx.id, row?.patient.name].filter(Boolean).join(" ") } };
}

export default async function PrescriptionPrintPage({ params, searchParams }: Props) {
  const { id, prescriptionId } = await params;
  const row = await load(id, prescriptionId);
  if (!row) notFound();
  const { patient, rx } = row;
  const clinic = await getClinic();
  const visits = visitsOf(rx);
  const facts = [
    ["Patient", patient.name ?? "-"],
    ["Age and gender", [patient.age && `${patient.age} years`, patient.gender].filter(Boolean).join(", ") || "-"],
    ["Phone", formatPhone(patient.phone)],
    ["Date", formatDate(rx.createdAt)],
  ];
  return (
    <div className="mx-auto max-w-[820px] p-4 print:max-w-none print:p-0">
      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3 print:hidden">
        <Link href={`/patients/${id}?tab=prescriptions`} className="btn">Back</Link>
        <PrintButton now={(await searchParams).save === "1"} />
      </div>
      <main className="relative flex min-h-[60rem] flex-col overflow-hidden rounded-3xl bg-white shadow-lg print:min-h-[270mm] print:rounded-none print:shadow-none">
        <header className="tone-solid tone-orange flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:px-8 sm:py-5 print:px-8 print:py-5">
          <span className="rounded-2xl bg-white px-4 py-3"><Image src="/logo.webp" alt={clinic.name} width={350} height={86} priority unoptimized className="h-auto w-52" /></span>
          <div className="text-right text-sm">
            <p className="text-xl font-bold">{rx.doctor}</p>
            <p>Prescription No. {rx.id}</p>
          </div>
        </header>
        <div aria-hidden className="h-1.5 bg-gold" />
        <Image src="/logo.webp" alt="" aria-hidden width={350} height={86} unoptimized className="pointer-events-none absolute top-2/3 left-1/2 h-auto w-3/4 -translate-x-1/2 opacity-[0.06]" />
        <div className="relative flex flex-1 flex-col p-4 sm:p-8 print:p-8">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-2xl border border-brand-500/30 bg-brand-50 p-4 text-sm sm:grid-cols-4 print:grid-cols-4">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-medium text-brand-700">{label}</dt>
                <dd className="font-semibold break-words">{value}</dd>
              </div>
            ))}
          </dl>
          {rx.procedure && <p className="mt-5 text-sm" dir="auto"><span className="font-semibold text-brand-700">Procedure:</span> <strong>{rx.procedure}</strong></p>}
          {rx.diagnosis && <p className="mt-2 text-sm" dir="auto"><span className="font-semibold text-brand-700">Diagnosis:</span> <strong>{rx.diagnosis}</strong></p>}
          {rx.medicines.length > 0 && (
            <>
              <p aria-hidden className="mt-5 text-4xl font-bold text-brand-600">℞</p>
              <ol className="mt-2 space-y-2">
                {rx.medicines.map((medicine, i) => (
                  <li key={i} className="flex break-inside-avoid gap-4 rounded-xl border-l-4 border-brand-500 bg-brand-50/70 px-4 py-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                    <div className="min-w-0">
                      <p className="font-bold break-words" dir="auto">{medicine.name}</p>
                      <p className="text-sm break-words">{[medicine.dose, medicine.frequency, medicine.duration].filter(Boolean).join(" · ")}</p>
                      {medicine.start && <p className="text-sm">Start from <strong>{dayText(medicine.start)}</strong></p>}
                      {medicine.instructions && <p className="text-sm break-words text-muted" dir="auto">{medicine.instructions}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
          {rx.advice && (
            <section className="mt-6 break-inside-avoid">
              <h2 className="mb-1.5 border-l-4 border-brand-500 pl-2 font-bold text-brand-700">Advice</h2>
              <p className="text-sm break-words whitespace-pre-wrap" dir="auto">{rx.advice}</p>
            </section>
          )}
          {(rx.firstVisit || visits.length > 0) && (
            <section className="mt-6 break-inside-avoid rounded-2xl border border-brand-500 bg-brand-50 p-4 text-sm">
              {rx.firstVisit && <p>First visit: <strong>{dayText(rx.firstVisit)}</strong></p>}
              {visits[0] && <p className="text-base">Next visit: <strong className="text-brand-700">{dayText(visits[0].at)}</strong>{visits[0].treatment && `, ${visits[0].treatment}`}</p>}
              {visits.length > 1 && (
                <>
                  <p className="mt-1 text-xs font-semibold text-brand-700">After that</p>
                  <ul className="mt-1 grid gap-x-6 gap-y-0.5 sm:grid-cols-2 print:grid-cols-2">
                    {visits.slice(1).map((visit, i) => <li key={i}>{dayText(visit.at)}{visit.treatment && `, ${visit.treatment}`}</li>)}
                  </ul>
                </>
              )}
            </section>
          )}
          <p className="mt-auto ml-auto w-60 break-inside-avoid pt-16 text-center text-sm"><span className="block border-t border-ink pt-1.5">{rx.doctor}</span><span className="block text-xs text-muted">Signature and stamp</span></p>
        </div>
        <footer className="tone-solid tone-orange relative px-4 py-3 text-center text-xs font-medium">{[clinic.name, clinic.address, clinic.phone].filter(Boolean).join(" · ")}</footer>
      </main>
    </div>
  );
}
