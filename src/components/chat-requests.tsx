import { QuickForm } from "@/components/quick-form";
import { Lock } from "lucide-react";
import Link from "next/link";
import { answerChatRequest, requestChat } from "@/app/(app)/actions";
import type { ChatRequestRow } from "@/lib/chat-access";
import { formatPhone } from "@/lib/phone";
import { formatDateTime } from "@/lib/time";
import { ActionForm } from "./action-form";
import { Empty } from "./ui";

const looks: Record<ChatRequestRow["status"], { label: string; tone: string }> = {
  pending: { label: "Waiting", tone: "bg-gold text-ink" },
  shared: { label: "Shared", tone: "bg-green-100 text-green-800" },
  declined: { label: "Declined", tone: "bg-red-100 text-red-800" },
  ended: { label: "No longer shared", tone: "bg-ink/8 text-ink" },
};

const Answer = ({ id, status, label, primary }: { id: number; status: "shared" | "declined" | "ended"; label: string; primary?: boolean }) => (
  <QuickForm action={answerChatRequest} done="Saved">
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="status" value={status} />
    <button className={primary ? "btn-primary" : "btn"}>{label}</button>
  </QuickForm>
);

/** Who asked for which chat, and for staff the buttons to answer. */
export function ChatRequestList({ rows, canAnswer, showClient = true, empty }: { rows: ChatRequestRow[]; canAnswer: boolean; showClient?: boolean; empty?: string }) {
  if (!rows.length) return empty ? <Empty>{empty}</Empty> : null;
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 flex-1 basis-60 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              {showClient ? (
                <Link href={`/patients/${row.patientId}?tab=chat`} className="font-semibold break-words hover:text-brand-600 hover:underline">{row.name ?? formatPhone(row.phone)}</Link>
              ) : (
                <strong>{row.doctor} wants to read this chat</strong>
              )}
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${looks[row.status].tone}`}>{looks[row.status].label}</span>
            </p>
            {row.reason && <p dir="auto" className="mt-0.5 break-words whitespace-pre-wrap">{row.reason}</p>}
            <p className="mt-0.5 text-xs text-muted">
              Asked by {row.doctor}, {formatDateTime(row.createdAt)}
              {row.answeredAt && ` · Answered${row.answeredBy ? ` by ${row.answeredBy}` : ""}, ${formatDateTime(row.answeredAt)}`}
            </p>
          </div>
          {canAnswer && row.status === "pending" && (
            <div className="flex gap-2">
              <Answer id={row.id} status="shared" label="Share chat" primary />
              <Answer id={row.id} status="declined" label="Decline" />
            </div>
          )}
          {canAnswer && row.status === "shared" && <Answer id={row.id} status="ended" label="Stop sharing" />}
        </li>
      ))}
    </ul>
  );
}

/** What a doctor sees in place of a chat that was not shared with them. */
export function AskForChat({ patientId, last }: { patientId: number; last?: ChatRequestRow }) {
  return (
    <div className="space-y-4 p-4 text-sm">
      <p className="flex gap-2.5">
        <Lock size={17} aria-hidden className="mt-0.5 shrink-0 text-brand-600" />
        {last?.status === "pending"
          ? `You asked for this chat on ${formatDateTime(last.createdAt)}. It opens here as soon as staff or an admin shares it.`
          : last?.status === "declined"
            ? "Your last request was declined. You can ask again."
            : "Only staff and admins read WhatsApp chats. If you need this one, ask them to share it."}
      </p>
      {last?.status !== "pending" && (
        <ActionForm action={requestChat.bind(null, patientId)} submit="Ask for the chat">
          <div>
            <label className="label" htmlFor="chatReason">Why you need it (optional)</label>
            <input className="input" id="chatReason" name="reason" dir="auto" maxLength={300} />
          </div>
        </ActionForm>
      )}
    </div>
  );
}
