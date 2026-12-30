import { eq, ne, and } from "drizzle-orm";
import { History, MessageCircleQuestionMark } from "lucide-react";
import type { Metadata } from "next";
import { ChatRequestList } from "@/components/chat-requests";
import { PageHeader, Section } from "@/components/ui";
import { chatRequests } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { listChatRequests } from "@/lib/chat-access";
import { readsChats } from "@/lib/roles";

export const metadata: Metadata = { title: "Chat requests" };

export default async function ChatRequestsPage() {
  const user = await requireUser();
  const canAnswer = readsChats(user.role);
  // Doctors see only what they asked for themselves.
  const mine = canAnswer ? undefined : eq(chatRequests.requestedBy, user.id);
  const [pending, answered] = await Promise.all([
    listChatRequests(and(mine, eq(chatRequests.status, "pending"))),
    listChatRequests(and(mine, ne(chatRequests.status, "pending"))),
  ]);
  return (
    <>
      <PageHeader title="Chat requests" />
      <p className="mb-5 max-w-2xl text-sm text-muted">
        {canAnswer
          ? "Doctors cannot read WhatsApp chats. When you share one, that doctor can read this client's chat until you stop sharing it."
          : "To ask for a chat, open the client's page and choose \"Ask for the chat\". Shared chats open on the same page."}
      </p>
      <div className="space-y-6">
        <Section title="Waiting for an answer" icon={MessageCircleQuestionMark} tone="gold" aside={<strong className="tabular-nums">{pending.length}</strong>}>
          <ChatRequestList rows={pending} canAnswer={canAnswer} empty="No requests are waiting." />
        </Section>
        <Section title="Answered" icon={History} tone="green">
          <ChatRequestList rows={answered} canAnswer={canAnswer} empty="Nothing here yet." />
        </Section>
      </div>
    </>
  );
}
