import Link from "next/link";
import { setAppointmentStatus } from "@/app/(app)/actions";
import type { Appointment, AppointmentStatus } from "@/db/schema";
import { formatPhone } from "@/lib/phone";
import { formatDate, formatTime } from "@/lib/time";
import { Empty, StatusBadge } from "./ui";

export type AppointmentRow = Appointment & { phone: string | null };

export function StatusButton({ id, status, label }: { id: number; status: AppointmentStatus; label: string }) {
  return (
    <form action={setAppointmentStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button className="btn px-2.5 py-1 text-xs">{label}</button>
    </form>
  );
}

export function AppointmentList({
  rows,
  empty,
  showDate = false,
}: {
  rows: AppointmentRow[];
  empty: string;
  showDate?: boolean;
}) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-stone-200">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className={showDate ? "w-36" : "w-20"}>
            <p className="font-semibold tabular-nums">{formatTime(row.startsAt)}</p>
            {showDate && <p className="text-xs text-stone-600">{formatDate(row.startsAt)}</p>}
          </div>
          <div className="min-w-44 flex-1">
            {row.patientId ? (
              <Link href={`/patients/${row.patientId}`} className="font-medium hover:text-brand-600 hover:underline">
                {row.bookedName}
              </Link>
            ) : (
              <span className="font-medium">{row.bookedName}</span>
            )}
            <p className="text-sm text-stone-600">
              {formatPhone(row.phone)}
              {row.treatment && ` · ${row.treatment}`}
              {row.walkIn && " · Walk-in"}
            </p>
            {row.notes && <p className="mt-0.5 text-sm break-words text-stone-600">{row.notes}</p>}
          </div>
          <StatusBadge status={row.status} />
          <div className="flex gap-1.5">
            {row.status === "scheduled" ? (
              <>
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
