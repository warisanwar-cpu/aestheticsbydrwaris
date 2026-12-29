import { and, count, desc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import { Clock, MessagesSquare, Zap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ChatThread } from "@/components/chat-thread";
import { InsightCard } from "@/components/insight-card";
import { Empty, PageHeader, StageBadge, stageTone, Tabs } from "@/components/ui";
import { db } from "@/db";
import { patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { listMessages } from "@/lib/queries";
import { clinicDay, dayRange, formatDate, formatTime } from "@/lib/time";
import { markFollowedUp } from "../actions";

export const metadata: Metadata = { title: "Inbox" };
const CHAT_LIMIT = 100;

export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  await requireUser();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const waiting = params.filter === "waiting";
  const chatId = /^\d{1,9}$/.test(String(params.chat)) ? Number(params.chat) : null;

  const today = clinicDay();
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  // "patients.id" is written out: Drizzle would shorten it to "id" here, which
  // Postgres reads as the message's own id.
  const [chats, [active], thread, [totals]] = await Promise.all([
    db()
      .select({
        id: patients.id,
        name: patients.name,
        phone: patients.phone,
        stage: patients.stage,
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
    db()
      .select({
        all: count(patients.lastMessageAt),
        today: sql<number>`count(*) filter (where ${patients.lastMessageAt} >= ${dayRange(today).start.toISOString()}::timestamptz)`.mapWith(Number),
        waiting: sql<number>`count(*) filter (where ${patients.needsFollowUp})`.mapWith(Number),
      })
      .from(patients),
  ]);

  const link = (next: { chat?: number; waiting?: boolean }) => {
    const search = new URLSearchParams();
    if (next.waiting ?? waiting) search.set("filter", "waiting");
    if (q) search.set("q", q);
    if (next.chat) search.set("chat", String(next.chat));
    return `/inbox${search.size ? `?${search}` : ""}`;
  };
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
            { href: link({ waiting: false }), label: "All chats", active: !waiting },
            { href: link({ waiting: true }), label: "Waiting for reply", active: waiting },
          ]}
        />
      </PageHeader>

      <div className="card grid animate-reveal overflow-hidden md:h-[calc(100dvh-12.5rem)] md:grid-cols-[22rem_1fr]">
        <div className={`min-h-0 flex-col border-line md:flex md:border-r ${active ? "hidden" : "flex"}`}>
          <form className="tone-orange tone-solid flex gap-2 p-3">
            {waiting && <input type="hidden" name="filter" value="waiting" />}
            <input key={q} className="input" type="search" name="q" defaultValue={q} placeholder="Search name, phone or message" aria-label="Search chats" />
            <button className="btn">Search</button>
          </form>
          {chats.length === 0 && <Empty>{q || waiting ? "No chats found." : "WhatsApp chats will appear here."}</Empty>}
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
                        {clinicDay(chat.lastMessageAt) === today ? formatTime(chat.lastMessageAt) : formatDate(chat.lastMessageAt)}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-muted">{chat.preview}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <StageBadge stage={chat.stage} />
                    {chat.needsFollowUp && <span className="rounded-full bg-gold px-2.5 py-0.5 text-xs font-medium text-ink">Waiting for reply</span>}
                  </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className={`min-h-0 min-w-0 flex-col md:flex ${active ? "flex" : "hidden"}`}>
          {active ? (
            <>
              <div className={`flex flex-wrap items-center gap-3 border-b border-line tone-solid px-4 py-3 ${stageTone[active.stage]}`}>
                <Link href={link({})} className="btn md:hidden">Back</Link>
                <Avatar name={active.name} seed={active.phone} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{active.name ?? "No name yet"}</p>
                  <p className="text-sm tabular-nums">{formatPhone(active.phone)}</p>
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
