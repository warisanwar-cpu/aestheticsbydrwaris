import { Bot } from "lucide-react";
import { Fragment } from "react";
import type { messages } from "@/db/schema";
import { clinicDay, formatDate, formatDateTime } from "@/lib/time";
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
  const today = clinicDay();
  return (
    <ul className={`chat-wallpaper flex flex-col-reverse gap-2 overflow-y-auto p-4 ${className}`}>
      {rows.map((message, i) => {
        const day = clinicDay(message.sentAt);
        const incoming = message.direction === "in";
        const firstOfDay = i === rows.length - 1 || clinicDay(rows[i + 1].sentAt) !== day;
        return (
          <Fragment key={message.id}>
            <li
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                incoming ? "self-start rounded-bl-md border border-ink/10 bg-white" : "self-end rounded-br-md bg-gradient-to-br from-brand-600 to-brand-700 text-white"
              }`}
            >
              {message.driveFileId && (
                <a href={`/api/images/${message.id}`} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private photo, must not go through the image optimizer */}
                  <img src={`/api/images/${message.id}`} alt="Photo sent by the client" loading="lazy" className="mb-1 h-52 max-w-full rounded-xl object-contain" />
                </a>
              )}
              <p className="break-words whitespace-pre-wrap">{message.body}</p>
              <p className={`mt-1 flex items-center gap-1 text-xs ${incoming ? "text-muted" : "text-white/85"}`}>
                {incoming ? "Client" : <><Bot size={13} aria-hidden /> AI assistant</>} · {formatDateTime(message.sentAt)}
              </p>
            </li>
            {firstOfDay && (
              <li className="my-1 self-center rounded-full bg-ink/75 px-3 py-1 text-xs font-medium text-white">{day === today ? "Today" : formatDate(message.sentAt)}</li>
            )}
          </Fragment>
        );
      })}
    </ul>
  );
}
