import { and } from "drizzle-orm";
import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InquiryFilters } from "@/components/inquiry";
import { Pages } from "@/components/pages";
import { countSteps, loadStep, pipelineSearch, StepSection, stepKeys, STEPS, type Step } from "@/components/pipeline";
import { PageHeader } from "@/components/ui";
import type { Inquiry, Interest } from "@/lib/ai-labels";
import { requireUser } from "@/lib/auth";
import { readsChats } from "@/lib/roles";
import { inquiryFilter } from "@/lib/queries";

export const metadata: Metadata = { title: "Pipeline" };
const PAGE_SIZE = 12;
const PREVIEW = 3;

export default async function PipelinePage({ searchParams }: PageProps<"/pipeline">) {
  const chats = readsChats((await requireUser()).role);
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const step = stepKeys.find((key) => key === params.step) ?? null;
  const page = Math.min(100_000, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const inquiry = inquiryFilter(params);
  const where = and(inquiry.where, pipelineSearch(q));

  const [counts, lists] = await Promise.all([
    countSteps(where),
    Promise.all((step ? [step] : stepKeys).map((key) => loadStep(key, step ? PAGE_SIZE : PREVIEW, step ? (page - 1) * PAGE_SIZE : 0, where))),
  ]);
  const most = Math.max(1, ...Object.values(counts));

  const link = (next: { step?: Step | ""; page?: number; type?: Inquiry | ""; interest?: Interest | "" }) => {
    const search = new URLSearchParams();
    const values = { step: next.step ?? step, q, type: next.type ?? inquiry.type, interest: next.interest ?? inquiry.interest };
    for (const [key, value] of Object.entries(values)) if (value) search.set(key, value);
    if (next.page && next.page > 1) search.set("page", String(next.page));
    return `/pipeline${search.size ? `?${search}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Client pipeline">
        <Link href="/patients/new?walkIn=1" className="btn-primary"><UserPlus size={16} /> Add walk-in</Link>
      </PageHeader>

      <nav aria-label="Steps" className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {stepKeys.map((key) => (
          <Link
            key={key}
            href={link({ step: key === step ? "" : key })}
            aria-current={key === step ? "true" : undefined}
            className={`tone-tile rounded-2xl p-3 transition hover:-translate-y-0.5 ${STEPS[key].tone} ${key === step ? "ring-3 ring-ink ring-offset-2" : step ? "opacity-70 hover:opacity-100" : ""}`}
          >
            <span className="block text-2xl font-bold tabular-nums">{counts[key].toLocaleString("en")}</span>
            <span className="block text-sm font-semibold">{STEPS[key].label}</span>
            <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/30">
              <span className="block h-full rounded-full bg-white" style={{ width: `${counts[key] ? Math.max(4, (counts[key] / most) * 100) : 0}%` }} />
            </span>
          </Link>
        ))}
      </nav>

      <form className="mb-3 flex max-w-xl gap-2">
        {step && <input type="hidden" name="step" value={step} />}
        {inquiry.type && <input type="hidden" name="type" value={inquiry.type} />}
        {inquiry.interest && <input type="hidden" name="interest" value={inquiry.interest} />}
        <input key={q} className="input" type="search" name="q" defaultValue={q} placeholder="Search name, phone or treatment" aria-label="Search pipeline" />
        <button className="btn">Search</button>
        {step && <Link href={link({ step: "" })} className="btn">All steps</Link>}
      </form>
      <InquiryFilters type={inquiry.type} interest={inquiry.interest} link={link} />

      {step ? (
        <StepSection step={step} chats={chats} cards={lists[0]} total={counts[step]}>
          <Pages page={page} size={PAGE_SIZE} total={counts[step]} link={(next) => link({ page: next })} />
        </StepSection>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
          {stepKeys.map((key, i) => <StepSection key={key} step={key} chats={chats} cards={lists[i]} total={counts[key]} href={link({ step: key })} />)}
        </div>
      )}
    </>
  );
}
