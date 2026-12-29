import { eq } from "drizzle-orm";
import { Sparkles } from "lucide-react";
import { db } from "@/db";
import { insights, type PatientDetails } from "@/db/schema";
import { TOPICS } from "@/lib/ai-labels";
import { InquiryBadge } from "./inquiry";
import { InterestBadge } from "./ui";

const labels: Record<keyof PatientDetails, string> = {
  gender: "Gender",
  ageRange: "Age",
  city: "City",
  concern: "Concern",
  duration: "Since",
  previousTreatment: "Tried before",
};

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div>
    <h3 className="mb-1.5 text-xs font-semibold text-muted">{title}</h3>
    <div className="flex flex-wrap gap-1.5">{children}</div>
  </div>
);

/** Gemini's reading of a patient's chat, bookings and staff records. */
export async function InsightCard({ patientId, className = "" }: { patientId: number; className?: string }) {
  const [insight] = await db().select().from(insights).where(eq(insights.patientId, patientId));
  const details = Object.entries(labels).flatMap(([key, label]) => {
    const value = insight?.details[key as keyof PatientDetails];
    return value ? [[label, value]] : [];
  });
  return (
    <div className={`space-y-4 bg-gradient-to-b from-brand-50 to-violet-50 p-4 text-sm ${className}`}>
      <p className="flex items-center gap-2 font-semibold">
        <span aria-hidden className="grid size-7 place-items-center rounded-lg bg-plum text-white"><Sparkles size={15} /></span>
        AI summary
      </p>
      {insight?.summary ? (
        <>
          <p className="break-words">{insight.summary}</p>
          <div className="flex flex-wrap gap-1.5">
            <InquiryBadge treatments={insight.treatments} />
            {insight.interest && <InterestBadge interest={insight.interest} />}
          </div>
          {insight.treatments.length > 0 && (
            <Group title="Treatments">
              {insight.treatments.map((name) => <span key={name} className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-medium text-violet-800">{name}</span>)}
            </Group>
          )}
          {insight.topics.length > 0 && (
            <Group title="Asked about">
              {insight.topics.map((topic) => <span key={topic} className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">{TOPICS[topic as keyof typeof TOPICS] ?? topic}</span>)}
            </Group>
          )}
          {details.length > 0 && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {details.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className="min-w-0 font-medium break-words">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </>
      ) : (
        <p className="text-muted">Appears a few minutes after a chat goes quiet, or soon after details or notes are saved.</p>
      )}
    </div>
  );
}
