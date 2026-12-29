import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { Banknote, CalendarCheck, CalendarDays, CalendarRange, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Pages } from "@/components/pages";
import { Empty, PageHeader, Section, StatTile } from "@/components/ui";
import { db } from "@/db";
import { patients, payments, procedures, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { METHODS, pkr } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { clinicDay, dayRange, formatDate, formatTime, shiftDay } from "@/lib/time";

export const metadata: Metadata = { title: "Payments" };
const PAGE_SIZE = 12;

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  await requireAdmin();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const page = Math.min(100_000, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const today = clinicDay();
  const since = (day: string) => sql`${payments.paidAt} >= ${dayRange(day).start.toISOString()}::timestamptz`;
  const periods = {
    today: { label: "Today", where: since(today), icon: CalendarDays, tone: "orange" },
    week: { label: "Last 7 days", where: since(shiftDay(today, -6)), icon: CalendarCheck, tone: "blue" },
    month: { label: "Last 30 days", where: since(shiftDay(today, -29)), icon: CalendarRange, tone: "violet" },
    all: { label: "All payments", where: undefined as SQL | undefined, icon: Wallet, tone: "green" },
  } as const;
  const keys = Object.keys(periods) as (keyof typeof periods)[];
  const period = keys.find((key) => key === params.period) ?? "all";

  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const where = and(
    periods[period].where,
    q
      ? or(ilike(patients.name, like), ilike(procedures.name, like), ilike(payments.note, like), digits.length >= 3 ? ilike(patients.phone, `%${digits}%`) : undefined)
      : undefined,
  );
  const total = (condition: SQL | undefined) => sql<number>`coalesce(sum(${payments.amount}) filter (where ${condition ?? sql`true`}), 0)`.mapWith(Number);
  const [rows, [totals]] = await Promise.all([
    db()
      .select({
        id: payments.id,
        amount: payments.amount,
        method: payments.method,
        note: payments.note,
        paidAt: payments.paidAt,
        patientId: patients.id,
        name: patients.name,
        phone: patients.phone,
        procedure: procedures.name,
        receiver: users.name,
      })
      .from(payments)
      .innerJoin(patients, eq(patients.id, payments.patientId))
      .leftJoin(procedures, eq(procedures.id, payments.procedureId))
      .leftJoin(users, eq(users.id, payments.receivedBy))
      .where(where)
      .orderBy(desc(payments.paidAt), desc(payments.id))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db()
      .select({
        today: total(periods.today.where),
        week: total(periods.week.where),
        month: total(periods.month.where),
        all: total(undefined),
        shown: total(where),
        rows: sql<number>`count(*) filter (where ${where ?? sql`true`})`.mapWith(Number),
      })
      .from(payments)
      .innerJoin(patients, eq(patients.id, payments.patientId))
      .leftJoin(procedures, eq(procedures.id, payments.procedureId)),
  ]);
  const link = (next: number) => {
    const search = new URLSearchParams({ period });
    if (q) search.set("q", q);
    if (next > 1) search.set("page", String(next));
    return `/payments?${search}`;
  };

  return (
    <>
      <PageHeader title="Payments" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {keys.map((key) => (
          <StatTile key={key} label={periods[key].label} value={pkr(totals[key])} icon={periods[key].icon} tone={periods[key].tone} href={`/payments?period=${key}`} />
        ))}
      </div>
      <Section title={`Payments received: ${periods[period].label.toLowerCase()}`} icon={Banknote} tone="green" aside={<strong className="tabular-nums">{pkr(totals.shown)}</strong>}>
        <form className="flex gap-2 border-b border-line p-3">
          <input type="hidden" name="period" value={period} />
          <input key={q} className="input" type="search" name="q" defaultValue={q} placeholder="Search name, phone, procedure or note" aria-label="Search payments" />
          <button className="btn">Search</button>
        </form>
        {rows.length === 0 ? (
          <Empty>No payments here. Add one on a client&apos;s page.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>{["Date", "Client", "For", "Paid by", "Received by", "Amount"].map((name) => <th key={name} className="px-4 py-3 font-medium whitespace-nowrap last:text-right">{name}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-brand-50">
                    <td className="px-4 py-2.5 whitespace-nowrap"><strong className="tabular-nums">{formatDate(row.paidAt)}</strong><span className="block text-xs text-muted">{formatTime(row.paidAt)}</span></td>
                    <td className="px-4 py-2.5">
                      <Link href={`/patients/${row.patientId}`} className="flex items-center gap-2.5 font-semibold hover:text-brand-600">
                        <Avatar name={row.name} seed={row.phone} size="size-8" />
                        <span>{row.name ?? "No name yet"}<span className="block text-xs font-normal whitespace-nowrap text-muted tabular-nums">{formatPhone(row.phone)}</span></span>
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">{row.procedure ?? "Consultation or other"}{row.note && <span className="block text-xs text-muted">{row.note}</span>}</td>
                    <td className="px-4 py-2.5">{METHODS[row.method]}</td>
                    <td className="px-4 py-2.5">{row.receiver ?? "-"}</td>
                    <td className="px-4 py-2.5 text-right font-bold whitespace-nowrap text-green-800 tabular-nums">{pkr(row.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pages page={page} size={PAGE_SIZE} total={totals.rows} link={link} />
      </Section>
    </>
  );
}
