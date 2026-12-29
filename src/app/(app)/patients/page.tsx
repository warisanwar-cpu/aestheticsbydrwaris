import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Empty, PageHeader, sourceLabels, StageBadge, stageLabels, Tabs } from "@/components/ui";
import { db } from "@/db";
import { patients, type Stage } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Patients" };
const PAGE_SIZE = 50;

export default async function PatientsPage({ searchParams }: PageProps<"/patients">) {
  await requireUser();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const page = Math.min(100_000, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const stage = patients.stage.enumValues.find((value) => value === params.stage);
  const followUp = params.stage === "followup";

  // Stored numbers start with 92, so 0300... is searched without its leading 0.
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const where = and(
    stage && eq(patients.stage, stage),
    followUp ? eq(patients.needsFollowUp, true) : undefined,
    q
      ? or(
          ilike(patients.name, like),
          ilike(patients.treatment, like),
          digits.length >= 3 ? ilike(patients.phone, `%${digits}%`) : undefined,
        )
      : undefined,
  );

  const [rows, [total]] = await Promise.all([
    db().select().from(patients).where(where).orderBy(desc(patients.createdAt), desc(patients.id)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
    db().select({ n: count() }).from(patients).where(where),
  ]);

  const filter = followUp ? "followup" : (stage ?? "");
  const link = (next: { stage?: string; page?: number }) => {
    const search = new URLSearchParams();
    const nextStage = next.stage ?? filter;
    if (nextStage) search.set("stage", nextStage);
    if (q) search.set("q", q);
    if (next.page && next.page > 1) search.set("page", String(next.page));
    return `/patients${search.size ? `?${search}` : ""}`;
  };
  const tabs = [
    { value: "", label: "All" },
    { value: "followup", label: "Waiting for reply" },
    ...(Object.keys(stageLabels) as Stage[]).map((value) => ({ value, label: stageLabels[value] })),
  ];

  return (
    <>
      <PageHeader title="Patients">
        <Link href="/patients/new" className="btn-primary"><UserPlus size={16} /> Add patient</Link>
      </PageHeader>
      <form className="mb-4 flex gap-2">
        {filter && <input type="hidden" name="stage" value={filter} />}
        <input key={q} className="input max-w-md" type="search" name="q" defaultValue={q} placeholder="Search name, phone or treatment" aria-label="Search patients" />
        <button className="btn">Search</button>
      </form>
      <div className="mb-4">
        <Tabs items={tabs.map((tab) => ({ href: link({ stage: tab.value }), label: tab.label, active: tab.value === filter }))} />
      </div>
      <div className="card overflow-x-auto">
        {rows.length === 0 ? (
          <Empty>No patients found.</Empty>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-gradient-to-r from-leaf/20 to-leaf/5">
              <tr>
                {["Name", "Phone", "Treatment", "Source", "Status", "Added"].map((heading) => (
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
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{formatPhone(p.phone)}</td>
                  <td className="px-4 py-3">{p.treatment ?? "-"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{sourceLabels[p.source]}</td>
                  <td className="px-4 py-3"><StageBadge stage={p.stage} /></td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="mt-4 flex items-center gap-3 text-sm text-muted">
        <span>{total.n} {total.n === 1 ? "patient" : "patients"}</span>
        {page > 1 && <Link className="btn" href={link({ page: page - 1 })}>Previous</Link>}
        {page * PAGE_SIZE < total.n && <Link className="btn" href={link({ page: page + 1 })}>Next</Link>}
      </div>
    </>
  );
}
