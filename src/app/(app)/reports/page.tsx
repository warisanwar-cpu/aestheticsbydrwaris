import { Banknote, CalendarCheck, CalendarX, CircleHelp, Clock, Flame, LineChart, MapPin, MessagesSquare, Route, Sparkles, Thermometer, UserPlus, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Bars, BusyHours } from "@/components/charts";
import { OUTCOMES, StackedColumns } from "@/components/stacked-columns";
import { TrendChart } from "@/components/trend-chart";
import { Empty, PageHeader, Section, sourceLabels, StatTile, statusLabels, Tabs } from "@/components/ui";
import { INTERESTS, TOPICS } from "@/lib/ai-labels";
import { requireReports } from "@/lib/auth";
import { readsChats } from "@/lib/roles";
import { pkr } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { loadMoney, loadReport, type Count } from "@/lib/reports";

export const metadata: Metadata = { title: "Reports" };

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
];
const shortDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });

const inOrder = (labels: Record<string, string>, counts: Count[]) =>
  Object.entries(labels).map(([key, label]) => ({ label, n: counts.find((row) => row.key === key)?.n ?? 0 }));
const sum = (counts: Count[]) => counts.reduce((total, row) => total + row.n, 0);
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "-");

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const user = await requireReports();
  const { days } = await searchParams;
  const range = RANGES.find((option) => String(option.days) === days) ?? RANGES[1];
  const report = await loadReport(range.days);
  const money = user.role === "admin" ? await loadMoney(range.days) : null;
  const chats = readsChats(user.role);
  const { totals } = report;
  const outcome = (key: string) => report.outcomes.find((row) => row.key === key)?.n ?? 0;
  const analysed = sum(report.interest);
  const noAnalysis = "Shown once some chats have been sorted.";

  const bookedTotal = sum(report.bookedTreatments);
  const profile = (kind: "gender" | "age" | "city") => {
    const found = report.profile.filter((row) => row.kind === kind);
    const items = found.map((row) => ({ label: row.key, n: row.n }));
    // Ages read best from young to old; the rest stay largest first.
    if (kind === "age") items.sort((a, b) => parseInt(a.label) - parseInt(b.label));
    return { items: items.slice(0, 10), total: sum(found) };
  };

  const stats = [
    { label: "Clients who messaged", value: totals.chats.toLocaleString("en"), icon: MessagesSquare, tone: "orange" },
    { label: "New clients", value: totals.new_patients.toLocaleString("en"), icon: UserPlus, tone: "blue" },
    { label: "New clients who booked", value: percent(totals.booked, totals.new_patients), icon: CalendarCheck, tone: "green" },
    { label: "No-show rate", value: percent(outcome("no_show"), outcome("no_show") + outcome("visited")), icon: CalendarX, tone: "gold" },
  ] as const;

  return (
    <>
      <PageHeader title="Reports">
        <Tabs items={RANGES.map((option) => ({ href: `/reports?days=${option.days}`, label: option.label, active: option === range }))} />
      </PageHeader>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <StatTile key={stat.label} {...stat} />
        ))}
      </div>

      {report.pending > 0 && (
        <p className="mb-6 text-sm text-muted">
          {report.pending.toLocaleString("en")} {report.pending === 1 ? "client" : "clients"} still being sorted. The charts update by themselves.
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="min-w-0 lg:col-span-2">
          <Section title={`Messages and appointments per ${report.unit}`} icon={LineChart}>
            <TrendChart
              heading={report.unit === "week" ? "Week starting" : "Day"}
              points={report.trend.map((row) => ({ label: shortDay.format(new Date(row.day)), chats: row.chats, visits: row.visits }))}
            />
          </Section>
        </div>

        {money && (
          <>
            <Section title={`Payments received: ${pkr(money.received)}`} icon={Banknote} tone="green">
              <Bars items={money.byProcedure.slice(0, 10).map((row) => ({ label: row.key, n: row.n }))} total={money.received} unit="PKR received" empty="No payments in this period." />
            </Section>
            <Section title={`Balance due: ${pkr(money.due)}`} icon={Wallet} aside={<span className="text-sm text-muted">All time</span>}>
              {money.dues.length === 0 && <Empty>Nobody owes anything.</Empty>}
              <ul className="divide-y divide-line">
                {money.dues.map((row) => (
                  <li key={row.id} className="flex justify-between gap-3 px-4 py-2.5 text-sm">
                    <Link href={`/patients/${row.id}`} className="font-medium hover:text-brand-600 hover:underline">{row.name ?? formatPhone(row.phone)}</Link>
                    <strong className="tabular-nums">{pkr(row.due)}</strong>
                  </li>
                ))}
              </ul>
            </Section>
          </>
        )}

        <div className="min-w-0 lg:col-span-2">
          <Section title={`Interested but not booked (${report.hotLeads[0]?.total ?? 0})`} icon={Flame} tone="gold">
            {report.hotLeads.length === 0 && <Empty>No hot leads without a booking.</Empty>}
            <ul className="divide-y divide-line">
              {report.hotLeads.map((lead) => (
                <li key={lead.id} className="px-4 py-3">
                  <Link href={chats ? `/inbox?chat=${lead.id}` : `/patients/${lead.id}`} className="font-medium hover:text-brand-600 hover:underline">{lead.name ?? formatPhone(lead.phone)}</Link>
                  {lead.name && <span className="ml-2 text-sm text-muted tabular-nums">{formatPhone(lead.phone)}</span>}
                  {chats && <p className="text-sm text-muted">{lead.summary}</p>}
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <Section title="From message to visit (new clients)" icon={Route} tone="blue">
          <Bars
            items={[
              { label: "New clients", n: totals.new_patients },
              { label: "Booked", n: totals.booked },
              { label: "Came to the clinic", n: totals.visited },
            ]}
            total={totals.new_patients}
            unit="new clients"
            empty="No new clients in this period."
          />
        </Section>
        <Section title="Interest level" icon={Thermometer}>
          <Bars items={inOrder(INTERESTS, report.interest)} total={analysed} unit="clients" empty={noAnalysis} />
        </Section>
        <Section title="Treatments clients ask about" icon={Sparkles}>
          <Bars items={report.treatments.map((row) => ({ label: row.key, n: row.n }))} total={analysed} unit="clients" empty={noAnalysis} />
        </Section>
        <Section title="What clients ask" icon={CircleHelp} tone="violet">
          <Bars items={report.topics.map((row) => ({ label: TOPICS[row.key as keyof typeof TOPICS] ?? row.key, n: row.n }))} total={analysed} unit="clients" empty={noAnalysis} />
        </Section>
        <div className="min-w-0 lg:col-span-2">
          <Section title={`Appointments per ${report.wide}: who came`} icon={CalendarCheck} tone="green">
            <StackedColumns
              series={OUTCOMES}
              empty="No appointments in this period."
              heading={report.wide === "month" ? "Month" : report.wide === "week" ? "Week starting" : "Day"}
              points={report.outcomeTrend.map(({ day, ...counts }) => ({ counts, label: (report.wide === "month" ? shortMonth : shortDay).format(new Date(day)) }))}
            />
          </Section>
        </div>
        <Section title="Treatments of clients who booked" icon={Sparkles} tone="green">
          <Bars items={report.bookedTreatments.map((row) => ({ label: row.key, n: row.n }))} total={bookedTotal} unit="mentions" empty={noAnalysis} />
        </Section>
        <Section title="Appointment results" icon={CalendarCheck} tone="green">
          <Bars items={inOrder(statusLabels, report.outcomes)} total={sum(report.outcomes)} unit="appointments" empty="No appointments in this period." />
        </Section>
        <Section title="Clients by gender" icon={Users} tone="violet">
          <Bars {...profile("gender")} unit="clients with a known gender" empty="No gender recorded yet." />
        </Section>
        <Section title="Clients by age" icon={Users} tone="violet">
          <Bars {...profile("age")} unit="clients with a known age" empty="No age recorded yet." />
        </Section>
        <Section title="Clients by city" icon={MapPin} tone="violet">
          <Bars {...profile("city")} unit="clients with a known city" empty="No city recorded yet." />
        </Section>
        <Section title="Where new clients come from" icon={MapPin} tone="blue">
          <Bars items={report.sources.map((row) => ({ label: sourceLabels[row.key as keyof typeof sourceLabels], n: row.n }))} total={totals.new_patients} unit="new clients" empty="No new clients in this period." />
        </Section>
        <div className="min-w-0 lg:col-span-2">
          <Section title="When people visit (Pakistan time)" icon={Clock} tone="green">
            <BusyHours cells={report.visitHours} unit="appointments" />
          </Section>
        </div>
        <div className="min-w-0 lg:col-span-2">
          <Section title="When clients message (Pakistan time)" icon={Clock}>
            <BusyHours cells={report.hours} unit="messages" />
          </Section>
        </div>
      </div>
    </>
  );
}
