import { CalendarCheck, CalendarRange, LineChart, Sparkles, Thermometer } from "lucide-react";
import Link from "next/link";
import type { AppointmentStatus } from "@/db/schema";
import { INTERESTS } from "@/lib/ai-labels";
import { loadOverview, loadWeekAhead } from "@/lib/reports";
import { Bars } from "./charts";
import { Donut } from "./donut";
import { OUTCOMES, StackedColumns } from "./stacked-columns";
import { TrendChart } from "./trend-chart";
import { Section } from "./ui";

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

/** For the reception: today and the week ahead. */
export function StaffCharts({ today }: { today: AppointmentStatus[] }) {
  return (
    <div className="mb-6 grid items-start gap-5 xl:grid-cols-3">
      <div className="min-w-0 xl:col-span-2"><WeekAhead /></div>
      <Section title="Today's visits so far" icon={CalendarCheck} tone="green">
        <Donut parts={outcomeParts(today.map((key) => ({ key, n: 1 })))} unit="bookings" empty="No visits booked for today." />
      </Section>
    </div>
  );
}

/** For admins and doctors: how the clinic is doing. */
export async function ClinicCharts() {
  const { trend, outcomes, treatments, interest } = await loadOverview(DAYS);
  const analysed = interest.reduce((sum, row) => sum + row.n, 0);
  const noAnalysis = "Shown once Gemini has read some chats.";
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
        <Bars items={treatments.map((row) => ({ label: row.key, n: row.n }))} total={analysed} unit="chats" empty={noAnalysis} />
      </Section>
      <Section title="How interested patients are" icon={Thermometer} tone="gold">
        <Donut
          parts={(Object.keys(INTERESTS) as (keyof typeof INTERESTS)[]).map((key) => ({ label: INTERESTS[key], n: interest.find((row) => row.key === key)?.n ?? 0, color: interestColor[key] }))}
          unit="chats"
          empty={noAnalysis}
        />
      </Section>
    </div>
  );
}
