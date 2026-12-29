import { CalendarCheck, CalendarX, CircleHelp, Clock, Flame, LineChart, MapPin, MessagesSquare, Route, Sparkles, Thermometer, UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Bars, BusyHours } from "@/components/charts";
import { OUTCOMES, StackedColumns } from "@/components/stacked-columns";
import { TrendChart } from "@/components/trend-chart";
import { Empty, PageHeader, Section, sourceLabels, StatTile, statusLabels, Tabs } from "@/components/ui";
import { INTERESTS, TOPICS } from "@/lib/ai-labels";
import { requireReports } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { loadReport, type Count } from "@/lib/reports";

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
  await requireReports();
  const { days } = await searchParams;
  const range = RANGES.find((option) => String(option.days) === days) ?? RANGES[1];
  const report = await loadReport(range.days);
  const { totals } = report;
  const outcome = (key: string) => report.outcomes.find((row) => row.key === key)?.n ?? 0;
  const analysed = sum(report.interest);
  const noAnalysis = "Shown once Gemini has read some chats.";

  const bookedTotal = sum(report.bookedTreatments);
  const profile = (kind: "gender" | "age" | "city") => {
    const found = report.profile.filter((row) => row.kind === kind);
    const items = found.map((row) => ({ label: row.key, n: row.n }));
    // Ages read best from young to old; the rest stay largest first.
    if (kind === "age") items.sort((a, b) => parseInt(a.label) - parseInt(b.label));
    return { items: items.slice(0, 10), total: sum(found) };
  };

  const stats = [
    { label: "Patients who messaged", value: totals.chats.toLocaleString("en"), icon: MessagesSquare, tone: "orange" },
    { label: "New patients", value: totals.new_patients.toLocaleString("en"), icon: UserPlus, tone: "blue" },
    { label: "New patients who booked", value: percent(totals.booked, totals.new_patients), icon: CalendarCheck, tone: "green" },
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
          Gemini still has {report.pending.toLocaleString("en")} {report.pending === 1 ? "chat" : "chats"} to read. The AI charts update as it goes.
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

        <div className="min-w-0 lg:col-span-2">
          <Section title={`Interested but not booked (${report.hotLeads[0]?.total ?? 0})`} icon={Flame} tone="gold" aside={<span className="text-sm text-muted">Found by Gemini</span>}>
            {report.hotLeads.length === 0 && <Empty>No hot leads without a booking.</Empty>}
            <ul className="divide-y divide-line">
              {report.hotLeads.map((lead) => (
                <li key={lead.id} className="px-4 py-3">
                  <Link href={`/inbox?chat=${lead.id}`} className="font-medium hover:text-brand-600 hover:underline">{lead.name ?? formatPhone(lead.phone)}</Link>
                  {lead.name && <span className="ml-2 text-sm text-muted tabular-nums">{formatPhone(lead.phone)}</span>}
                  <p className="text-sm text-muted">{lead.summary}</p>
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <Section title="From message to visit (new patients)" icon={Route} tone="blue">
          <Bars
            items={[
              { label: "New patients", n: totals.new_patients },
              { label: "Booked", n: totals.booked },
              { label: "Came to the clinic", n: totals.visited },
            ]}
            total={totals.new_patients}
            unit="new patients"
            empty="No new patients in this period."
          />
        </Section>
        <Section title="Interest level (Gemini)" icon={Thermometer}>
          <Bars items={inOrder(INTERESTS, report.interest)} total={analysed} unit="chats" empty={noAnalysis} />
        </Section>
        <Section title="Treatments patients ask about (Gemini)" icon={Sparkles}>
          <Bars items={report.treatments.map((row) => ({ label: row.key, n: row.n }))} total={analysed} unit="chats" empty={noAnalysis} />
        </Section>
        <Section title="What patients ask (Gemini)" icon={CircleHelp} tone="violet">
          <Bars items={report.topics.map((row) => ({ label: TOPICS[row.key as keyof typeof TOPICS] ?? row.key, n: row.n }))} total={analysed} unit="chats" empty={noAnalysis} />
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
        <Section title="Treatments of patients who booked (Gemini)" icon={Sparkles} tone="green">
          <Bars items={report.bookedTreatments.map((row) => ({ label: row.key, n: row.n }))} total={bookedTotal} unit="mentions" empty={noAnalysis} />
        </Section>
        <Section title="Appointment results" icon={CalendarCheck} tone="green">
          <Bars items={inOrder(statusLabels, report.outcomes)} total={sum(report.outcomes)} unit="appointments" empty="No appointments in this period." />
        </Section>
        <Section title="Patients by gender" icon={Users} tone="violet">
          <Bars {...profile("gender")} unit="patients with a known gender" empty="No gender recorded yet." />
        </Section>
        <Section title="Patients by age" icon={Users} tone="violet">
          <Bars {...profile("age")} unit="patients with a known age" empty="No age recorded yet." />
        </Section>
        <Section title="Patients by city" icon={MapPin} tone="violet">
          <Bars {...profile("city")} unit="patients with a known city" empty="No city recorded yet." />
        </Section>
        <Section title="Where new patients come from" icon={MapPin} tone="blue">
          <Bars items={report.sources.map((row) => ({ label: sourceLabels[row.key as keyof typeof sourceLabels], n: row.n }))} total={totals.new_patients} unit="new patients" empty="No new patients in this period." />
        </Section>
        <div className="min-w-0 lg:col-span-2">
          <Section title="When patients visit (Pakistan time)" icon={Clock} tone="green">
            <BusyHours cells={report.visitHours} unit="appointments" />
          </Section>
        </div>
        <div className="min-w-0 lg:col-span-2">
          <Section title="When patients message (Pakistan time)" icon={Clock}>
            <BusyHours cells={report.hours} unit="messages" />
          </Section>
        </div>
      </div>
    </>
  );
}
