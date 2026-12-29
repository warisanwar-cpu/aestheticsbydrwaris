import { count } from "drizzle-orm";
import { Banknote, CalendarCheck, CalendarRange, Columns3, LineChart, Shapes, Sparkles, Thermometer } from "lucide-react";
import Link from "next/link";
import { db } from "@/db";
import { patients, type AppointmentStatus, type Stage } from "@/db/schema";
import { INQUIRIES, INTERESTS } from "@/lib/ai-labels";
import { pkr } from "@/lib/money";
import { loadMoney, loadOverview, loadWeekAhead } from "@/lib/reports";
import { Bars } from "./charts";
import { Donut } from "./donut";
import { OUTCOMES, StackedColumns } from "./stacked-columns";
import { TrendChart } from "./trend-chart";
import { Section, stageLabels } from "./ui";

const DAYS = 30;
const shortDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" });
const interestColor = { hot: "#c2371a", warm: "#e0901f", cold: "#2a78d6" };
const CALLS = [
  { key: "confirmed", name: "Confirmed by phone", color: "#2a78d6" },
  { key: "to_call", name: "Still to call", color: "#ef5824" },
];

const outcomeParts = (counts: { key: string; n: number }[]) => {
  const n = (...keys: AppointmentStatus[]) => counts.filter((row) => keys.includes(row.key as AppointmentStatus)).reduce((sum, row) => sum + row.n, 0);
  const values: Record<string, number> = { came: n("arrived", "visited"), scheduled: n("scheduled"), no_show: n("no_show"), cancelled: n("cancelled") };
  return OUTCOMES.map((series) => ({ label: series.name, n: values[series.key], color: series.color }));
};

async function WeekAhead() {
  const days = await loadWeekAhead();
  return (
    <Section title="Next 7 days: bookings" icon={CalendarRange} tone="blue" aside={<Link href="/appointments?view=calls" className="text-sm font-semibold text-brand-700 hover:underline">Call list</Link>}>
      <StackedColumns
        heading="Day"
        series={CALLS}
        points={days.map(({ day, ...counts }) => ({ label: weekday.format(new Date(day)), counts }))}
        empty="No bookings in the next 7 days."
      />
    </Section>
  );
}

async function Stages() {
  const counts = await db().select({ stage: patients.stage, n: count() }).from(patients).groupBy(patients.stage);
  const items = (Object.keys(stageLabels) as Stage[]).map((stage) => ({ label: stageLabels[stage], n: counts.find((row) => row.stage === stage)?.n ?? 0 }));
  return (
    <Section title="Where clients are now" icon={Columns3} aside={<Link href="/pipeline" className="text-sm font-semibold text-brand-700 hover:underline">Pipeline</Link>}>
      <Bars items={items} total={items.reduce((sum, item) => sum + item.n, 0)} unit="clients" empty="No clients yet." />
    </Section>
  );
}

/** For the reception: today and the week ahead. */
export async function StaffCharts({ today }: { today: AppointmentStatus[] }) {
  return (
    <div className="mb-6 grid items-start gap-5 lg:grid-cols-2 xl:grid-cols-3">
      <WeekAhead />
      <Section title="Today's visits so far" icon={CalendarCheck} tone="green">
        <Donut parts={outcomeParts(today.map((key) => ({ key, n: 1 })))} unit="bookings" empty="No visits booked for today." />
      </Section>
      <Stages />
    </div>
  );
}

/** For admins and doctors: how the clinic is doing. */
export async function ClinicCharts({ income }: { income: boolean }) {
  const money = income ? await loadMoney(DAYS) : null;
  const { trend, outcomes, treatments, interest, inquiries } = await loadOverview(DAYS);
  const analysed = interest.reduce((sum, row) => sum + row.n, 0);
  const noAnalysis = "Shown once some chats have been sorted.";
  return (
    <div className="mb-6 grid items-start gap-5 lg:grid-cols-2 xl:grid-cols-3">
      <div className="min-w-0 lg:col-span-2">
        <Section title={`Messages and appointments, last ${DAYS} days`} icon={LineChart} aside={<Link href="/reports" className="text-sm font-semibold text-brand-700 hover:underline">Full report</Link>}>
          <TrendChart heading="Day" points={trend.map((row) => ({ label: shortDay.format(new Date(row.day)), chats: row.chats, visits: row.visits }))} />
        </Section>
      </div>
      <Section title={`Did they come? Last ${DAYS} days`} icon={CalendarCheck} tone="green">
        <Donut parts={outcomeParts(outcomes)} unit="appointments" empty="No appointments in the last 30 days." />
      </Section>
      <WeekAhead />
      <Section title="Most wanted treatments" icon={Sparkles} tone="violet">
        <Bars items={treatments.map((row) => ({ label: row.key, n: row.n }))} total={analysed} unit="clients" empty={noAnalysis} />
      </Section>
      <Section title="How interested clients are" icon={Thermometer} tone="gold">
        <Donut
          parts={(Object.keys(INTERESTS) as (keyof typeof INTERESTS)[]).map((key) => ({ label: INTERESTS[key], n: interest.find((row) => row.key === key)?.n ?? 0, color: interestColor[key] }))}
          unit="clients"
          empty={noAnalysis}
        />
      </Section>
      <Stages />
      <Section title="Inquiries by type" icon={Shapes} tone="blue">
        <Bars items={inquiries.map(({ inquiry, n }) => ({ label: INQUIRIES[inquiry].label, n }))} total={inquiries.reduce((sum, row) => sum + row.n, 0)} unit="inquiries" empty={noAnalysis} />
      </Section>
      {money && (
        <Section title={`Payments, last ${DAYS} days`} icon={Banknote} tone="green" aside={<strong className="tabular-nums">{pkr(money.received)}</strong>}>
          <Bars items={money.byProcedure.slice(0, 7).map((row) => ({ label: row.key, n: row.n }))} total={money.received} unit="PKR received" empty="No payments in the last 30 days." />
        </Section>
      )}
    </div>
  );
}
