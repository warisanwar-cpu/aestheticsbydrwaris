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
          className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
            message.direction === "in" ? "self-start bg-stone-100" : "self-end bg-brand-50"
          }`}
        >
          <p className="break-words whitespace-pre-wrap">{message.body}</p>
          <p className="mt-1 text-xs text-stone-600">
            {message.direction === "in" ? "Patient" : "AI assistant"} · {formatDateTime(message.sentAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}
