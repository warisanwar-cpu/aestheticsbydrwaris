import { eq } from "drizzle-orm";
import { db } from "@/db";
import { insights } from "@/db/schema";
import { INTERESTS } from "@/lib/ai-labels";

/** Gemini's reading of a patient's chat. Shows nothing until there is one. */
export async function InsightCard({ patientId }: { patientId: number }) {
  const [insight] = await db().select().from(insights).where(eq(insights.patientId, patientId));
  if (!insight?.summary) return null;
  return (
    <div className="border-b border-line bg-brand-50 px-4 py-3 text-sm">
      <p><span className="font-semibold">AI summary:</span> {insight.summary}</p>
      <p className="mt-1 text-muted">
        {insight.interest && `Interest: ${INTERESTS[insight.interest]}`}
        {insight.treatments.length > 0 && ` · ${insight.treatments.join(", ")}`}
      </p>
    </div>
  );
}
