import { and, count, desc, eq, getTableColumns, ilike, or, sql } from "drizzle-orm";
import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { InquiryBadge, InquiryFilters } from "@/components/inquiry";
import { Empty, KindBadge, kinds, PageHeader, sourceLabels, StageBadge, stageLabels, Tabs, TravelBadge } from "@/components/ui";
import { db } from "@/db";
import { insights, patients, type Stage } from "@/db/schema";
import type { Inquiry, Interest } from "@/lib/ai-labels";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { inquiryFilter, isFromAway, kind, type Kind } from "@/lib/queries";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Clients" };
const PAGE_SIZE = 50;

export default async function PatientsPage({ searchParams }: PageProps<"/patients">) {
  await requireUser();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const page = Math.min(100_000, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const stage = patients.stage.enumValues.find((value) => value === params.stage);
  const followUp = params.stage === "followup";
  const away = params.stage === "away";
  const onlyKind = (Object.keys(kinds) as Kind[]).find((value) => value === params.stage);

  // Stored numbers start with 92, so 0300... is searched without its leading 0.
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const inquiry = inquiryFilter(params);
  const where = and(
    inquiry.where,
    stage && eq(patients.stage, stage),
    away ? isFromAway : undefined,
    onlyKind && sql`${kind} = ${onlyKind}`,
    followUp ? eq(patients.needsFollowUp, true) : undefined,
    q
      ? or(
          ilike(patients.name, like),
          ilike(patients.treatment, like),
          digits.length >= 3 ? ilike(patients.phone, `%${digits}%`) : undefined,
        )
      : undefined,
  );

  const [rows, [total], byKind] = await Promise.all([
    db().select({ ...getTableColumns(patients), treatments: insights.treatments, interest: insights.interest, kind }).from(patients).leftJoin(insights, eq(insights.patientId, patients.id)).where(where).orderBy(desc(patients.createdAt), desc(patients.id)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
    db().select({ n: count() }).from(patients).leftJoin(insights, eq(insights.patientId, patients.id)).where(where),
    db().select({ kind, n: count() }).from(patients).leftJoin(insights, eq(insights.patientId, patients.id)).groupBy(sql`1`),
  ]);

  const filter = followUp ? "followup" : away ? "away" : (onlyKind ?? stage ?? "");
  const link = (next: { stage?: string; page?: number; type?: Inquiry | ""; interest?: Interest | "" }) => {
    const search = new URLSearchParams();
    const nextStage = next.stage ?? filter;
    if (nextStage) search.set("stage", nextStage);
    if (q) search.set("q", q);
    const type = next.type ?? inquiry.type;
    if (type) search.set("type", type);
    const interest = next.interest ?? inquiry.interest;
    if (interest) search.set("interest", interest);
    if (next.page && next.page > 1) search.set("page", String(next.page));
    return `/patients${search.size ? `?${search}` : ""}`;
  };
  const tabs = [
    { value: "", label: "Everyone" },
    ...(Object.keys(kinds) as Kind[]).map((value) => ({ value, label: `${kinds[value].plural} (${byKind.find((row) => row.kind === value)?.n ?? 0})` })),
    { value: "followup", label: "Waiting for reply" },
    { value: "away", label: "Outside Lahore" },
    ...(Object.keys(stageLabels) as Stage[]).map((value) => ({ value, label: stageLabels[value] })),
  ];

  return (
    <>
      <PageHeader title="Clients">
        <Link href="/patients/new" className="btn-primary"><UserPlus size={16} /> Add client</Link>
      </PageHeader>
      <form className="mb-4 flex gap-2">
        {filter && <input type="hidden" name="stage" value={filter} />}
        {inquiry.type && <input type="hidden" name="type" value={inquiry.type} />}
        {inquiry.interest && <input type="hidden" name="interest" value={inquiry.interest} />}
        <input key={q} className="input max-w-md" type="search" name="q" defaultValue={q} placeholder="Search name, phone or treatment" aria-label="Search clients" />
        <button className="btn">Search</button>
      </form>
      <div className="mb-4">
        <Tabs items={tabs.map((tab) => ({ href: link({ stage: tab.value }), label: tab.label, active: tab.value === filter }))} />
      </div>
      <InquiryFilters type={inquiry.type} interest={inquiry.interest} link={link} />
      <div className="card overflow-x-auto">
        {rows.length === 0 ? (
          <Empty>Nobody found.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-gradient-to-r from-leaf/20 to-leaf/5">
              <tr>
                {["Name", "Type", "Phone", "Inquiry", "Treatment", "Source", "Status", "Added"].map((heading) => (
                  <th key={heading} className="px-4 py-3 font-medium">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-brand-50">
                  <td className="px-4 py-3">
                    <Link href={`/patients/${p.id}`} className="inline-flex items-center gap-3 font-semibold hover:text-brand-600 hover:underline"><Avatar name={p.name} seed={p.phone} size="size-9" />{p.name ?? "No name yet"}</Link>
                    {p.needsFollowUp && <span className="ml-2 text-xs font-medium whitespace-nowrap text-brand-600">Waiting for reply</span>}
                  </td>
                  <td className="px-4 py-3"><KindBadge kind={p.kind} /></td>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{formatPhone(p.phone)}</td>
                  <td className="px-4 py-3"><span className="flex flex-wrap gap-1.5"><InquiryBadge treatments={p.treatments} interest={p.interest} /></span></td>
                  <td className="px-4 py-3">{p.treatment ?? "-"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{sourceLabels[p.source]}</td>
                  <td className="px-4 py-3"><span className="flex flex-wrap gap-1.5"><StageBadge stage={p.stage} /><TravelBadge city={p.city} /></span></td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="mt-4 flex items-center gap-3 text-sm text-muted">
        <span>{total.n} {total.n === 1 ? "person" : "people"}</span>
        {page > 1 && <Link className="btn" href={link({ page: page - 1 })}>Previous</Link>}
        {page * PAGE_SIZE < total.n && <Link className="btn" href={link({ page: page + 1 })}>Next</Link>}
      </div>
    </>
  );
}
