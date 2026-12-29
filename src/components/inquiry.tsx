import Link from "next/link";
import { INQUIRIES, inquiryOf, INTERESTS, type Inquiry, type Interest } from "@/lib/ai-labels";
import { InterestBadge } from "./ui";

/** What the patient wants, in the colour of its group. Found by Gemini. */
export function InquiryBadge({ treatments, interest }: { treatments: string[] | null; interest?: Interest | null }) {
  const inquiry = inquiryOf(treatments);
  return (
    <>
      {inquiry && <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${INQUIRIES[inquiry].color}`}>{INQUIRIES[inquiry].label}</span>}
      {interest === "hot" && <InterestBadge interest="hot" />}
    </>
  );
}

const dots: Record<Interest, string> = { hot: "bg-brand-600", warm: "bg-gold", cold: "bg-sky" };

/** Filter by treatment group and by how keen the patient is. `link` keeps the page's other filters. */
export function InquiryFilters({ type, interest, link }: { type: Inquiry | null; interest: Interest | null; link: (next: { type?: Inquiry | ""; interest?: Interest | "" }) => string }) {
  const chip = (key: string, label: string, dot: string, active: boolean, href: string) => (
    <Link
      key={key}
      href={href}
      aria-current={active ? "true" : undefined}
      className={`flex min-h-8 items-center gap-2 rounded-full border px-3 text-xs font-semibold whitespace-nowrap transition ${active ? "border-ink bg-ink text-white" : "border-ink/15 bg-white hover:border-brand-500"}`}
    >
      <span aria-hidden className={`size-2.5 rounded-full ${dot}`} />
      {label}
    </Link>
  );
  return (
    <div className="mb-4 flex flex-wrap items-center gap-1.5">
      {(Object.keys(INQUIRIES) as Inquiry[]).map((key) => chip(key, INQUIRIES[key].label, INQUIRIES[key].color, key === type, link({ type: key === type ? "" : key })))}
      <span aria-hidden className="mx-1 h-5 w-px bg-ink/20" />
      {(Object.keys(INTERESTS) as Interest[]).map((key) => chip(key, `${INTERESTS[key]} leads`, dots[key], key === interest, link({ interest: key === interest ? "" : key })))}
    </div>
  );
}
