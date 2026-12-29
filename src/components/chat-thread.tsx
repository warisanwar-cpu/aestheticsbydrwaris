import type { messages } from "@/db/schema";
import { formatDateTime } from "@/lib/time";
import { Empty } from "./ui";

/** Expects newest first; column-reverse opens the chat at the latest message. */
export function ChatThread({
  messages: rows,
  className = "",
}: {
  messages: (typeof messages.$inferSelect)[];
  className?: string;
}) {
  if (!rows.length) return <Empty>No WhatsApp messages from this number.</Empty>;
  return (
    <ul className={`flex flex-col-reverse gap-2 overflow-y-auto p-4 ${className}`}>
      {rows.map((message) => (
        <li
          key={message.id}
          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${
            message.direction === "in" ? "self-start rounded-bl-md bg-ink/5" : "self-end rounded-br-md bg-brand-100"
          }`}
        >
          {message.driveFileId && (
            <a href={`/api/images/${message.id}`} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- private photo, must not go through the image optimizer */}
              <img src={`/api/images/${message.id}`} alt="Photo sent by the patient" loading="lazy" className="mb-1 h-52 max-w-full rounded-xl object-contain" />
            </a>
          )}
          <p className="break-words whitespace-pre-wrap">{message.body}</p>
          <p className="mt-1 text-xs text-muted">
            {message.direction === "in" ? "Patient" : "AI assistant"} · {formatDateTime(message.sentAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}
