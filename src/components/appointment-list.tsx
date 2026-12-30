import { QuickForm } from "@/components/quick-form";
import { Phone } from "lucide-react";
import Link from "next/link";
import { recordCall, setAppointmentStatus } from "@/app/(app)/actions";
import type { Appointment, AppointmentStatus } from "@/db/schema";
import { pkr } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { formatDate, formatDateTime, formatTime } from "@/lib/time";
import { CallBadge, Empty, StatusBadge, statusLabels, statusTone, TravelBadge } from "./ui";

export type AppointmentRow = Appointment & { phone: string | null; city: string | null; caller: string | null; marker: string | null; paid: number };

export function StatusButton({ id, status, label }: { id: number; status: AppointmentStatus; label: string }) {
  return (
    <QuickForm action={setAppointmentStatus} done={`Marked as ${statusLabels[status].toLowerCase()}`}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button className="btn btn-sm">{label}</button>
    </QuickForm>
  );
}

export function CallButton({ id, result, label }: { id: number; result: "confirmed" | "no_answer"; label: string }) {
  return (
    <QuickForm action={recordCall} done={result === "confirmed" ? "Booking confirmed" : "Saved: no answer"}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="result" value={result} />
      <button className="btn btn-sm">{label}</button>
    </QuickForm>
  );
}

/** What staff recorded: "Hair PRP · Dr. Waris Anwar · PKR 15,000 paid". */
const done = (row: AppointmentRow) =>
  [row.treatmentDone, row.doctor, row.paid > 0 && `${pkr(row.paid)} paid`].filter(Boolean).join(" · ");

export function AppointmentList({
  rows,
  empty,
  showDate = false,
  selectable = false,
  calling = false,
}: {
  rows: AppointmentRow[];
  empty: string;
  showDate?: boolean;
  /** Adds tick boxes that belong to the BulkBar form. */
  selectable?: boolean;
  /** For the confirmation calls: the buttons are about the call, not the visit. */
  calling?: boolean;
}) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => (
        <li key={row.id} className={`tone-row flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 ${statusTone[row.status]}`}>
          {selectable && <input type="checkbox" name="ids" value={row.id} form="bulk-mark" aria-label={`Select ${row.bookedName}`} className="size-4 accent-brand-600" />}
          <div className={showDate ? "w-36" : "w-20"}>
            <p className="font-semibold tabular-nums">{formatTime(row.startsAt)}</p>
            {showDate && <p className="text-xs text-muted">{formatDate(row.startsAt)}</p>}
          </div>
          <div className="min-w-44 flex-1">
            {row.patientId ? (
              <Link href={`/patients/${row.patientId}`} className="font-medium hover:text-brand-600 hover:underline">
                {row.bookedName}
              </Link>
            ) : (
              <span className="font-medium">{row.bookedName}</span>
            )}
            <p className="text-sm text-muted">
              {formatPhone(row.phone)}
              {row.treatment && ` · ${row.treatment}`}
              {row.sessionNo && ` · Session ${row.sessionNo}`}
              {row.walkIn && " · Walk-in"}
            </p>
            {row.notes && <p className="mt-0.5 text-sm break-words text-muted">{row.notes}</p>}
            {calling && row.callResult === "no_answer" && row.calledAt && (
              <p className="mt-0.5 text-sm text-amber-900">Last called {formatDateTime(row.calledAt)}{row.caller && ` by ${row.caller}`}</p>
            )}
            {done(row) && <p className="mt-0.5 text-sm break-words">{done(row)}</p>}
            {row.visitNotes && <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">{row.visitNotes}</p>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {!calling && <StatusBadge status={row.status} />}
            <CallBadge visit={row} />
            <TravelBadge city={row.city} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Link href={`/appointments/${row.id}`} className="btn btn-sm">Details</Link>
            {calling ? (
              <>
                {row.phone && <a href={`tel:+${row.phone}`} className="btn btn-sm"><Phone size={14} /> Call</a>}
                <CallButton id={row.id} result="confirmed" label="Confirmed" />
                <CallButton id={row.id} result="no_answer" label="No answer" />
                <StatusButton id={row.id} status="cancelled" label="Cancel" />
              </>
            ) : row.status === "scheduled" ? (
              <>
                {row.callResult !== "confirmed" && row.startsAt >= new Date() && <CallButton id={row.id} result="confirmed" label="Confirmed" />}
                <StatusButton id={row.id} status="arrived" label="Arrived" />
                <StatusButton id={row.id} status="no_show" label="No-show" />
                <StatusButton id={row.id} status="cancelled" label="Cancel" />
              </>
            ) : (
              <>
                {row.status === "arrived" && <StatusButton id={row.id} status="visited" label="Visit done" />}
                <StatusButton id={row.id} status={row.status === "visited" ? "arrived" : "scheduled"} label="Undo" />
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
