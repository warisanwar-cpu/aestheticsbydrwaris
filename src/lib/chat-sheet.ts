import { parseCsv } from "./csv";
import { normalizePhone } from "./phone";

export type SheetChat = {
  phone: string;
  text: string;
  type: "text" | "image";
  reply: string;
  sentAt: Date;
  /** Same id the n8n import uses, so either route can be repeated safely. */
  externalId: string;
};

/** Dates without a timezone are clinic time (UTC+5). */
export function parseSheetTime(value: string): Date | null {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const time = hasZone
    ? Date.parse(value)
    : Date.parse(`${value.replace("T", " ")} UTC`) - 5 * 3_600_000;
  return Number.isNaN(time) ? null : new Date(time);
}

/** Reads the "Ai Chat History" sheet that the WhatsApp workflow writes. */
export function readChatSheet(csv: string) {
  const [header = [], ...rows] = parseCsv(csv);
  return readChatRows(header, rows);
}

export function readChatRows(header: string[], rows: string[][]): { chats: SheetChat[]; skipped: number } | { error: string } {
  const names = header.map((name) => name.trim().toLowerCase());
  const column = (name: string) => names.indexOf(name);
  const id = column("conversation id");
  const message = column("customer message");
  const reply = column("ai replies");
  const time = column("time stamp");
  const intent = column("intent");
  if (id < 0 || message < 0 || time < 0) {
    return { error: "This file needs the columns: Conversation Id, Customer Message, Ai Replies, Time Stamp" };
  }

  const chats: SheetChat[] = [];
  for (const cells of rows) {
    const cell = (index: number) => (cells[index] ?? "").trim();
    // Rounded ids like 9.23E+11 have lost their last digits and cannot be used.
    const phone = /e\+/i.test(cell(id)) ? null : normalizePhone(cell(id), true);
    const sentAt = parseSheetTime(cell(time));
    if (!phone || !sentAt || !cell(message)) continue;
    chats.push({
      phone,
      sentAt,
      text: cell(message),
      reply: cell(reply),
      type: cell(intent) === "image" ? "image" : "text",
      externalId: `sheet-${cell(id)}-${cell(time)}`,
    });
  }
  return { chats, skipped: rows.length - chats.length };
}
