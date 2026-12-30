import { Download } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { howToTake } from "@/components/prescriptions";
import { PrintButton } from "@/components/print-button";
import { kinds, sourceLabels, statusLabels } from "@/components/ui";
import { getClinic } from "@/lib/settings";
import { requireUser } from "@/lib/auth";
import { METHODS, pkr } from "@/lib/money";
import { loadPatientFile } from "@/lib/patient-file";
import { formatPhone } from "@/lib/phone";
import { formatDate, formatDateTime } from "@/lib/time";

// The browser suggests this as the PDF's file name.
export const metadata: Metadata = { title: { absolute: "Client record - Dr. Waris Anwar Aesthetics" } };

function Table({ title, head, rows }: { title: string; head: string[]; rows: ReactNode[][] }) {
  if (!rows.length) return null;
  return (
    <section className="mt-6 overflow-x-auto print:overflow-visible">
      <h2 className="mb-2 border-l-4 border-brand-500 pl-2 text-base font-bold">{title}</h2>
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr className="bg-brand-600 text-white">{head.map((name) => <th key={name} className="px-2 py-1.5 font-semibold">{name}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i} className="break-inside-avoid border-b border-line align-top even:bg-brand-50">
              {cells.map((cell, j) => <td key={j} className="px-2 py-1.5 break-words whitespace-pre-wrap">{cell || "-"}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default async function PrintPage({ params, searchParams }: PageProps<"/patients/[id]/print">) {
  await requireUser();
  const { id } = await params;
  const file = /^\d{1,9}$/.test(id) ? await loadPatientFile(Number(id)) : null;
  if (!file) notFound();
  const withNotes = (await searchParams).notes === "1";
  const { patient, care, insight } = file;
  const inquiry = file.history.find((event) => event.type === "Inquiry");
  const facts: [string, ReactNode][] = [
    ["Name", patient.name],
    ["Phone", formatPhone(patient.phone)],
    ["Age", patient.age ?? insight?.details.ageRange],
    ["Gender", patient.gender],
    ["City", patient.city],
    ["First contact", inquiry && `${formatDate(inquiry.at)}, ${sourceLabels[patient.source]}`],
    ["Interested in", insight?.treatments.join(", ") || patient.treatment],
    ["Main concern", patient.concern],
    ["Medical history", patient.medicalHistory],
  ];
  const title = (visit: (typeof file.visits)[number]) => `${visit.treatmentDone ?? visit.treatment ?? "Visit"}${visit.sessionNo ? `, session ${visit.sessionNo}` : ""}`;

  const clinic = await getClinic();
  return (
    <div className="mx-auto max-w-[820px] p-4 print:max-w-none print:p-0">
      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3 print:hidden">
        <Link href={`/patients/${id}`} className="btn">Back</Link>
        <PrintButton />
        <a href={`/api/patients/${id}/export${withNotes ? "?notes=1" : ""}`} className="btn"><Download size={16} /> Download CSV</a>
        <Link href={`/patients/${id}/print${withNotes ? "" : "?notes=1"}`} replace className="btn">{withNotes ? "Leave out staff notes" : "Include staff notes"}</Link>
      </div>

      <main className="rounded-3xl bg-white p-4 shadow-lg sm:p-8 print:rounded-none print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b-4 border-brand-500 pb-4">
          <Image src="/logo.webp" alt="Dr. Waris Anwar Aesthetics" width={350} height={86} priority unoptimized className="h-auto w-60" />
          <div className="text-right text-sm">
            <p className="text-lg font-bold">{kinds[file.kind].label} record</p>
            <p className="text-muted">No. {patient.id} · {formatDate(new Date())}</p>
          </div>
        </header>

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 print:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-medium break-words whitespace-pre-wrap">{value || "-"}</dd>
            </div>
          ))}
        </dl>

        <Table
          title="Procedures"
          head={["Procedure", "Doctor", "Sessions done", "Price", "Paid", "Due"]}
          rows={care.procedures.map((plan) => {
            const sessions = file.visits.filter((visit) => visit.procedureId === plan.id && visit.status !== "cancelled");
            return [plan.name, plan.doctor, `${sessions.filter((visit) => visit.status === "visited").length} of ${sessions.length}`, plan.price !== null && pkr(plan.price), pkr(plan.received), pkr(plan.due)];
          })}
        />
        <Table
          title="Visits"
          head={["Date", "Treatment", "Doctor", "Status", "Doctor's notes"]}
          rows={file.past.map((visit) => [formatDateTime(visit.startsAt), title(visit), visit.doctor, statusLabels[visit.status], visit.visitNotes])}
        />
        <Table
          title="Prescriptions"
          head={["Date", "Procedure", "Diagnosis", "Medicines", "Next visit", "Doctor"]}
          rows={file.prescriptions.map((item) => [formatDateTime(item.createdAt), item.procedure, item.diagnosis, item.medicines.map((medicine) => [medicine.name, howToTake(medicine)].filter(Boolean).join(": ")).join("\n"), item.nextVisit && formatDate(new Date(`${item.nextVisit}T12:00:00+05:00`)), item.doctor])}
        />
        <Table title="Coming appointments" head={["Date", "Treatment", "Doctor"]} rows={file.upcoming.map((visit) => [formatDateTime(visit.startsAt), title(visit), visit.doctor])} />
        <Table
          title="Payments"
          head={["Date", "For", "Paid by", "Note", "Amount"]}
          rows={care.payments.map((payment) => [formatDateTime(payment.paidAt), payment.procedure ?? "Consultation or other", METHODS[payment.method], payment.note, pkr(payment.amount)])}
        />
        {(care.payments.length > 0 || care.due > 0) && (
          <p className="mt-3 flex justify-end gap-6 text-sm">
            <span>Total paid: <strong>{pkr(care.received)}</strong></span>
            <span>Balance due: <strong>{pkr(care.due)}</strong></span>
          </p>
        )}
        {withNotes && <Table title="Staff notes" head={["Date", "Note", "Written by"]} rows={file.notes.map((note) => [formatDateTime(note.createdAt), note.body, note.author])} />}
        <footer className="mt-8 border-t border-line pt-3 text-center text-xs text-muted">{[clinic.name, clinic.address, clinic.phone].filter(Boolean).join(" · ")} · Confidential record</footer>
      </main>
    </div>
  );
}
