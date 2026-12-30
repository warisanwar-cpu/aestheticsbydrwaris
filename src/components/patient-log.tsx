import { and, desc, inArray, sql, type SQL } from "drizzle-orm";
import Link from "next/link";
import { appointments } from "@/db/schema";
import { pkr } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { listAppointments } from "@/lib/queries";
import { formatDate, formatTime } from "@/lib/time";
import type { AppointmentRow } from "./appointment-list";
import { Avatar } from "./avatar";
import { Empty, StatusBadge, statusTone } from "./ui";

/** When the patient came: the recorded time, or else the booked one. */
export const cameAt = sql`coalesce(${appointments.arrivedAt}, ${appointments.startsAt})`;
export const listVisits = (where: SQL | undefined, limit: number, offset = 0) =>
  listAppointments(and(inArray(appointments.status, ["arrived", "visited"]), where), desc(cameAt), limit, offset);

/** Who came to the clinic, latest first, and who on the team recorded it. */
export function VisitTable({ rows, empty }: { rows: AppointmentRow[]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="tone-thead">
              <tr>{["Came on", "Patient", "Treatment", "Doctor", "Status", "Paid", "Recorded by", ""].map((name) => <th key={name} className="px-4 py-3 font-medium whitespace-nowrap">{name}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => {
                const at = row.arrivedAt ?? row.startsAt;
                return (
                  <tr key={row.id} className={`tone-row ${statusTone[row.status]}`}>
                    <td className="px-4 py-2.5 whitespace-nowrap"><strong className="tabular-nums">{formatTime(at)}</strong><span className="block text-xs text-muted">{formatDate(at)}</span></td>
                    <td className="px-4 py-2.5">
                      <Link href={row.patientId ? `/patients/${row.patientId}` : `/appointments/${row.id}`} className="flex items-center gap-2.5 font-semibold hover:text-brand-600">
                        <Avatar name={row.bookedName} seed={row.phone} size="size-8" />
                        <span>{row.bookedName}<span className="block text-xs font-normal whitespace-nowrap text-muted tabular-nums">{formatPhone(row.phone)}</span></span>
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">{row.treatmentDone ?? row.treatment ?? "-"}{row.sessionNo && `, session ${row.sessionNo}`}</td>
                    <td className="px-4 py-2.5">{row.doctor ?? "-"}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={row.status} /></td>
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{row.paid ? pkr(row.paid) : "-"}</td>
                    <td className="px-4 py-2.5">{row.marker ?? "-"}</td>
                    <td className="px-4 py-2.5 text-right"><Link href={`/appointments/${row.id}`} className="btn btn-sm">Details</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
  );
}
