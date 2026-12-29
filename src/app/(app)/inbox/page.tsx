import { and, desc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { Avatar } from "@/components/avatar";
import { ChatThread } from "@/components/chat-thread";
import { InsightCard } from "@/components/insight-card";
import { Empty, PageHeader, StageBadge, Tabs } from "@/components/ui";
import { db } from "@/db";
import { patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { listMessages } from "@/lib/queries";
import { clinicDay, formatDate, formatTime } from "@/lib/time";
import { markFollowedUp } from "../actions";

export const metadata: Metadata = { title: "Inbox" };
const CHAT_LIMIT = 100;

export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  await requireUser();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const waiting = params.filter === "waiting";
  const chatId = /^\d{1,9}$/.test(String(params.chat)) ? Number(params.chat) : null;

  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  // "patients.id" is written out: Drizzle would shorten it to "id" here, which
  // Postgres reads as the message's own id.
  const [chats, [active], thread] = await Promise.all([
    db()
      .select({
        id: patients.id,
        name: patients.name,
        phone: patients.phone,
        needsFollowUp: patients.needsFollowUp,
        lastMessageAt: patients.lastMessageAt,
        preview: sql<string | null>`(select left(m.body, 90) from messages m where m.patient_id = patients.id order by m.sent_at desc, m.id desc limit 1)`,
      })
      .from(patients)
      .where(
        and(
          isNotNull(patients.lastMessageAt),
          waiting ? eq(patients.needsFollowUp, true) : undefined,
          q
            ? or(
                ilike(patients.name, like),
                digits.length >= 3 ? ilike(patients.phone, `%${digits}%`) : undefined,
                sql`exists (select 1 from messages m where m.patient_id = patients.id and m.body ilike ${like})`,
              )
            : undefined,
        ),
      )
      .orderBy(desc(patients.lastMessageAt))
      .limit(CHAT_LIMIT),
    chatId ? db().select().from(patients).where(eq(patients.id, chatId)) : [],
    chatId ? listMessages(chatId) : [],
  ]);

  const link = (next: { chat?: number; waiting?: boolean }) => {
    const search = new URLSearchParams();
    if (next.waiting ?? waiting) search.set("filter", "waiting");
    if (q) search.set("q", q);
    if (next.chat) search.set("chat", String(next.chat));
    return `/inbox${search.size ? `?${search}` : ""}`;
  };
  const today = clinicDay();

  return (
    <>
      <AutoRefresh seconds={10} />
      <PageHeader title="Inbox">
        <Tabs
          items={[
            { href: link({ waiting: false }), label: "All chats", active: !waiting },
            { href: link({ waiting: true }), label: "Waiting for reply", active: waiting },
          ]}
        />
      </PageHeader>

      <div className="card grid animate-reveal overflow-hidden md:h-[calc(100dvh-12.5rem)] md:grid-cols-[22rem_1fr]">
        <div className={`min-h-0 flex-col border-line md:flex md:border-r ${active ? "hidden" : "flex"}`}>
          <form className="flex gap-2 border-b border-line p-3">
            {waiting && <input type="hidden" name="filter" value="waiting" />}
            <input key={q} className="input" type="search" name="q" defaultValue={q} placeholder="Search name, phone or message" aria-label="Search chats" />
            <button className="btn">Search</button>
          </form>
          {chats.length === 0 && <Empty>{q || waiting ? "No chats found." : "WhatsApp chats will appear here."}</Empty>}
          <ul className="min-h-0 space-y-0.5 overflow-y-auto p-2">
            {chats.map((chat) => (
              <li key={chat.id}>
                <Link
                  href={link({ chat: chat.id })}
                  aria-current={chat.id === chatId ? "true" : undefined}
                  className={`flex items-center gap-3 rounded-2xl p-2.5 transition ${chat.id === chatId ? "bg-brand-100" : "hover:bg-ink/5"}`}
                >
                  <Avatar name={chat.name} />
                  <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold">{chat.name ?? formatPhone(chat.phone)}</span>
                    {chat.lastMessageAt && (
                      <span className="shrink-0 text-xs text-muted">
                        {clinicDay(chat.lastMessageAt) === today ? formatTime(chat.lastMessageAt) : formatDate(chat.lastMessageAt)}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-muted">{chat.preview}</span>
                  {chat.needsFollowUp && <span className="mt-1 block text-xs font-semibold text-brand-600">Waiting for reply</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className={`min-h-0 min-w-0 flex-col md:flex ${active ? "flex" : "hidden"}`}>
          {active ? (
            <>
              <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
                <Link href={link({})} className="btn md:hidden">Back</Link>
                <Avatar name={active.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{active.name ?? "No name yet"}</p>
                  <p className="text-sm text-muted tabular-nums">{formatPhone(active.phone)}</p>
                </div>
                <StageBadge stage={active.stage} />
                {active.needsFollowUp && (
                  <form action={markFollowedUp}>
                    <input type="hidden" name="id" value={active.id} />
                    <button className="btn">Mark as replied</button>
                  </form>
                )}
                <Link href={`/patients/${active.id}`} className="btn">Patient page</Link>
              </div>
              <InsightCard patientId={active.id} />
              <ChatThread messages={thread} className="max-h-[70dvh] min-h-0 flex-1 md:max-h-none" />
            </>
          ) : (
            <div className="m-auto"><Empty>Choose a chat to read it.</Empty></div>
          )}
        </div>
      </div>
    </>
  );
}
