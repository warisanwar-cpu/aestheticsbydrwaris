import { eq } from "drizzle-orm";
import { db } from "@/db";
import { insights, type PatientDetails } from "@/db/schema";
import { InterestBadge } from "./ui";

const labels: Record<keyof PatientDetails, string> = {
  gender: "Gender",
  ageRange: "Age",
  city: "City",
  concern: "Concern",
  duration: "Since",
  previousTreatment: "Tried before",
};

/** Gemini's reading of a patient's chat. Shows nothing until there is one. */
export async function InsightCard({ patientId }: { patientId: number }) {
  const [insight] = await db().select().from(insights).where(eq(insights.patientId, patientId));
  if (!insight?.summary) return null;
  const details = Object.entries(labels).flatMap(([key, label]) => {
    const value = insight.details[key as keyof PatientDetails];
    return value ? [[label, value]] : [];
  });
  return (
    <div className="border-b border-line bg-gradient-to-r from-brand-50 to-violet-50 px-4 py-3 text-sm">
      <p><span className="font-semibold">AI summary:</span> {insight.summary}</p>
      <p className="mt-2 flex flex-wrap gap-1.5">
        {insight.interest && <InterestBadge interest={insight.interest} />}
        {insight.treatments.map((name) => (
          <span key={name} className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-medium text-violet-800">{name}</span>
        ))}
      </p>
      {details.length > 0 && (
        <dl className="mt-2 flex flex-wrap gap-1.5">
          {details.map(([label, value]) => (
            <div key={label} className="rounded-full border border-line bg-white px-2.5 py-0.5 text-xs">
              <dt className="inline text-muted">{label}: </dt>
              <dd className="inline font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
