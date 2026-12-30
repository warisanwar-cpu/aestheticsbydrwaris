import { QuickForm } from "@/components/quick-form";
import { and, count, desc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import { ArrowDownUp, Clock, MessagesSquare, Zap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ChatThread } from "@/components/chat-thread";
import { InquiryBadge, InquiryFilters } from "@/components/inquiry";
import { InsightCard } from "@/components/insight-card";
import { MarkRead } from "@/components/mark-read";
import { Empty, KindBadge, PageHeader, StageBadge, stageTone, Tabs } from "@/components/ui";
import { db } from "@/db";
import { insights, patients } from "@/db/schema";
import type { Inquiry, Interest } from "@/lib/ai-labels";
import { requireChats } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { unreadOf } from "@/lib/unread";
import { chatTimes, inquiryFilter, kind, listMessages } from "@/lib/queries";
import { clinicDay, dayRange, formatDateTime, formatTime, shortDate } from "@/lib/time";
import { markFollowedUp } from "../actions";

export const metadata: Metadata = { title: "Inbox" };
const CHAT_LIMIT = 100;

export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  const user = await requireChats();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const waiting = params.filter === "waiting";
  const onlyNew = params.filter === "new";
  const unread = unreadOf(user.id);
  const inquiry = inquiryFilter(params);
  const hotFirst = params.sort === "hot";
  const chatId = /^\d{1,9}$/.test(String(params.chat)) ? Number(params.chat) : null;

  const today = clinicDay();
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  // "patients.id" is written out: Drizzle would shorten it to "id" here, which
  // Postgres reads as the message's own id.
  const [chats, [active], thread, times, [totals]] = await Promise.all([
    db()
      .select({
        id: patients.id,
        name: patients.name,
        phone: patients.phone,
        stage: patients.stage,
        kind,
        unread,
        needsFollowUp: patients.needsFollowUp,
        treatments: insights.treatments,
        interest: insights.interest,
        lastMessageAt: patients.lastMessageAt,
        preview: sql<string | null>`(select left(m.body, 90) from messages m where m.patient_id = patients.id and m.direction = 'in' order by m.sent_at desc, m.id desc limit 1)`,
      })
      .from(patients)
      .leftJoin(insights, eq(insights.patientId, patients.id))
      .where(
        and(
          inquiry.where,
          isNotNull(patients.lastMessageAt),
          waiting ? eq(patients.needsFollowUp, true) : undefined,
          // The open chat stays in the list after it has been read.
          onlyNew ? or(sql`${unread} > 0`, chatId ? eq(patients.id, chatId) : undefined) : undefined,
          q
            ? or(
                ilike(patients.name, like),
                digits.length >= 3 ? ilike(patients.phone, `%${digits}%`) : undefined,
                sql`exists (select 1 from messages m where m.patient_id = patients.id and m.body ilike ${like})`,
              )
            : undefined,
        ),
      )
      .orderBy(...(hotFirst ? [sql`array_position(array['hot', 'warm', 'cold'], ${insights.interest}) nulls last`] : []), desc(patients.lastMessageAt))
      .limit(CHAT_LIMIT),
    chatId ? db().select().from(patients).where(eq(patients.id, chatId)) : [],
    chatId ? listMessages(chatId) : [],
    chatId ? chatTimes(chatId) : null,
    db()
      .select({
        all: count(patients.lastMessageAt),
        today: sql<number>`count(*) filter (where ${patients.lastMessageAt} >= ${dayRange(today).start.toISOString()}::timestamptz)`.mapWith(Number),
        waiting: sql<number>`count(*) filter (where ${patients.needsFollowUp})`.mapWith(Number),
      })
      .from(patients),
  ]);

  const link = (next: { chat?: number; filter?: "" | "waiting" | "new"; type?: Inquiry | ""; interest?: Interest | ""; hotFirst?: boolean }) => {
    const search = new URLSearchParams();
    const filter = next.filter ?? (waiting ? "waiting" : onlyNew ? "new" : "");
    if (filter) search.set("filter", filter);
    if (q) search.set("q", q);
    const type = next.type ?? inquiry.type;
    if (type) search.set("type", type);
    const interest = next.interest ?? inquiry.interest;
    if (interest) search.set("interest", interest);
    if (next.hotFirst ?? hotFirst) search.set("sort", "hot");
    if (next.chat) search.set("chat", String(next.chat));
    return `/inbox${search.size ? `?${search}` : ""}`;
  };
  const newestIn = thread.find((message) => message.direction === "in");
  const tiles = [
    { label: "All chats", n: totals.all, tone: "tone-blue", icon: MessagesSquare, href: "/inbox" },
    { label: "Active today", n: totals.today, tone: "tone-green", icon: Zap, href: "/inbox" },
    { label: "Waiting for reply", n: totals.waiting, tone: "tone-gold", icon: Clock, href: "/inbox?filter=waiting" },
  ];

  return (
    <>
      <PageHeader title="Inbox">
        <Tabs
          items={[
            { href: link({ filter: "" }), label: "All chats", active: !waiting && !onlyNew },
            { href: link({ filter: "new" }), label: "New messages", active: onlyNew },
            { href: link({ filter: "waiting" }), label: "Waiting for reply", active: waiting },
          ]}
        />
      </PageHeader>
      <div className="flex flex-wrap items-start justify-between gap-x-4">
        <InquiryFilters type={inquiry.type} interest={inquiry.interest} link={link} />
        <Link href={link({ hotFirst: !hotFirst })} className="btn btn-sm mb-4"><ArrowDownUp size={14} /> {hotFirst ? "Sorted: hot leads first" : "Sorted: newest first"}</Link>
      </div>

      <div className="card grid animate-reveal overflow-hidden md:h-[max(28rem,calc(100dvh-15.5rem))] md:grid-cols-[19rem_1fr]">
        <div className={`min-h-0 flex-col border-line md:flex md:border-r ${active ? "hidden" : "flex"}`}>
          <form className="tone-orange tone-solid flex gap-2 p-3">
            {inquiry.type && <input type="hidden" name="type" value={inquiry.type} />}
            {inquiry.interest && <input type="hidden" name="interest" value={inquiry.interest} />}
            {hotFirst && <input type="hidden" name="sort" value="hot" />}
            {(waiting || onlyNew) && <input type="hidden" name="filter" value={waiting ? "waiting" : "new"} />}
            <input key={q} className="input" type="search" name="q" defaultValue={q} placeholder="Search name, phone or message" aria-label="Search chats" />
            <button className="btn">Search</button>
          </form>
          {chats.length === 0 && <Empty>{onlyNew ? "No new messages. They appear here by themselves." : q || waiting ? "No chats found." : "WhatsApp chats will appear here."}</Empty>}
          <ul className="min-h-0 space-y-1.5 overflow-y-auto bg-canvas p-2">
            {chats.map((chat) => (
              <li key={chat.id}>
                <Link
                  href={link({ chat: chat.id })}
                  aria-current={chat.id === chatId ? "true" : undefined}
                  className={`tone-soft flex items-center gap-3 rounded-2xl border-l-4 border-(--tone) p-2.5 transition hover:shadow-md ${stageTone[chat.stage]} ${chat.id === chatId ? "shadow-md ring-2 ring-brand-500" : ""}`}
                >
                  <Avatar name={chat.name} seed={chat.phone} />
                  <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold">{chat.name ?? formatPhone(chat.phone)}</span>
                    {chat.lastMessageAt && (
                      <span className="shrink-0 text-xs text-muted">
                        {clinicDay(chat.lastMessageAt) === today ? "Today" : shortDate(chat.lastMessageAt)}, {formatTime(chat.lastMessageAt)}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className={`min-w-0 flex-1 truncate text-sm ${chat.unread > 0 && chat.id !== chatId ? "font-semibold text-ink" : "text-muted"}`}>{chat.preview}</span>
                    {chat.unread > 0 && chat.id !== chatId && <span className="shrink-0 rounded-full bg-green-600 px-2 text-xs font-bold text-white">{chat.unread} new</span>}
                  </span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <KindBadge kind={chat.kind} />
                    <InquiryBadge treatments={chat.treatments} interest={chat.interest} />
                    {chat.needsFollowUp && <span className="rounded-full bg-gold px-2.5 py-0.5 text-xs font-medium text-ink">Waiting for reply</span>}
                  </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className={`min-h-0 min-w-0 flex-col ${active ? "flex xl:grid xl:grid-cols-[minmax(0,1fr)_18rem] xl:grid-rows-[auto_auto_minmax(0,1fr)]" : "hidden md:flex"}`}>
          {active ? (
            <>
              <div className={`flex flex-wrap items-center gap-3 border-b border-line tone-solid xl:col-span-2 px-4 py-3 ${stageTone[active.stage]}`}>
                <Link href={link({})} className="btn md:hidden">Back</Link>
                <Avatar name={active.name} seed={active.phone} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{active.name ?? "No name yet"}</p>
                  <p className="text-sm tabular-nums">{formatPhone(active.phone)}</p>
                </div>
                <StageBadge stage={active.stage} />
                {active.needsFollowUp && (
                  <QuickForm action={markFollowedUp} done="Marked as replied">
                    <input type="hidden" name="id" value={active.id} />
                    <button className="btn">Mark as replied</button>
                  </QuickForm>
                )}
                <Link href={`/patients/${active.id}`} className="btn">Client page</Link>
              </div>
              {times?.first && (
                <p className="flex flex-wrap gap-x-4 gap-y-0.5 border-b border-line bg-white px-4 py-2 text-xs text-muted xl:col-span-2">
                  <span>First chat: <strong className="text-ink">{formatDateTime(times.first)}</strong></span>
                  {times.lastClient && <span>Client last wrote: <strong className="text-ink">{formatDateTime(times.lastClient)}</strong></span>}
                  {times.lastAssistant && <span>AI last replied: <strong className="text-ink">{formatDateTime(times.lastAssistant)}</strong></span>}
                </p>
              )}
              <InsightCard patientId={active.id} className="max-h-56 overflow-y-auto border-b border-line xl:order-last xl:max-h-none xl:border-b-0 xl:border-l" />
              {newestIn && <MarkRead patientId={active.id} messageId={newestIn.id} />}
              <ChatThread messages={thread} className="max-h-[70dvh] min-h-0 flex-1 md:max-h-none" />
            </>
          ) : (
            <div className="chat-wallpaper flex flex-1 flex-col items-center justify-center p-6">
              <span aria-hidden className="grid size-20 place-items-center rounded-3xl bg-gradient-to-br from-brand-500 to-gold text-white shadow-lg"><MessagesSquare size={36} /></span>
              <p className="mt-4 text-lg font-bold">Choose a chat to read it</p>
              <div className="mt-6 grid w-full max-w-xl grid-cols-3 gap-3">
                {tiles.map(({ label, n, tone, icon: Icon, href }) => (
                  <Link key={label} href={href} className={`tone-tile rounded-2xl p-4 transition hover:-translate-y-0.5 ${tone}`}>
                    <Icon size={18} aria-hidden />
                    <span className="mt-2 block text-3xl font-bold tabular-nums">{n.toLocaleString("en")}</span>
                    <span className="text-sm">{label}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
