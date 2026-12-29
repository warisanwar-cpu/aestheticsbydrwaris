import "server-only";
import { and, between, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { googleAccount, messages, patients, type SyncStatus } from "@/db/schema";
import { ingestEvent, type CalendarEvent } from "./calendar-ingest";
import { readChatRows } from "./chat-sheet";
import { wantsFollowUp } from "./follow-up";
import { googleConfigured, googleFetch, GoogleError } from "./google";
import { importChats } from "./import-chats";
import { normalizePhone } from "./phone";

// Three small requests per round stay far below Google's limits.
const EVERY_MS = 10_000;
const AFTER_ERROR_MS = 60_000;
const IMAGE_FOLDER = process.env.GOOGLE_DRIVE_FOLDER || "Dr Waris Anwar Chat Images";
type Account = typeof googleAccount.$inferSelect;

const save = (values: Partial<Account>) => db().update(googleAccount).set(values).where(eq(googleAccount.id, 1));

/** New rows of the chat history sheet. `sheetRow` is the last row already read. */
async function syncSheet(account: Account) {
  const id = process.env.GOOGLE_SHEET_ID;
  if (!id) throw new Error("GOOGLE_SHEET_ID is not set");
  const read = async (from: number) => {
    const response = await googleFetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values:batchGet`, [
      ["ranges", "A1:Z1"],
      ["ranges", `A${from}:Z`],
      ["valueRenderOption", "UNFORMATTED_VALUE"],
      ["dateTimeRenderOption", "FORMATTED_STRING"],
    ]);
    const [head, body] = (await response.json()).valueRanges as { values?: unknown[][] }[];
    const text = (rows: unknown[][] = []) => rows.map((row) => row.map((cell) => String(cell ?? "")));
    return { header: text(head.values)[0] ?? [], rows: text(body.values) };
  };

  let from = Math.max(2, account.sheetRow);
  let { header, rows } = await read(from);
  // The last row read should still be there. If not, rows were deleted: start over.
  if (!rows.length && from > 2) {
    from = 2;
    ({ header, rows } = await read(from));
  }
  // Only the last known row came back: nothing new.
  if (!rows.length || (from > 2 && rows.length === 1)) return;
  const sheet = readChatRows(header, rows);
  if ("error" in sheet) throw new Error(sheet.error);
  if (sheet.chats.length) await importChats(sheet.chats);
  await save({ sheetRow: from + rows.length - 1 });
}

/** Changed, new and cancelled calendar events since the last sync. */
async function syncCalendar(account: Account) {
  const id = process.env.GOOGLE_CALENDAR_ID;
  if (!id) throw new Error("GOOGLE_CALENDAR_ID is not set");
  let syncToken = account.calendarToken;
  let pageToken = "";
  for (;;) {
    let data: { items?: CalendarEvent[]; nextPageToken?: string; nextSyncToken?: string };
    try {
      const response = await googleFetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events`, {
        maxResults: "250",
        ...(syncToken ? { syncToken } : {}),
        ...(pageToken ? { pageToken } : {}),
      });
      data = await response.json();
    } catch (err) {
      if (!(err instanceof GoogleError && err.status === 410 && syncToken)) throw err;
      syncToken = null; // Google forgot this token: read everything again.
      pageToken = "";
      continue;
    }
    for (const event of data.items ?? []) await ingestEvent(event);
    if (data.nextPageToken) pageToken = data.nextPageToken;
    else {
      if (data.nextSyncToken) await save({ calendarToken: data.nextSyncToken });
      return;
    }
  }
}

/** Patient photos, saved by the workflow as <phone>_<date>_<time>.jpg. */
async function syncDrive(account: Account) {
  const files = "https://www.googleapis.com/drive/v3/files";
  const folders = await (
    await googleFetch(files, {
      q: `name = '${IMAGE_FOLDER.replace(/['\\]/g, "\\$&")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
      fields: "files(id)",
    })
  ).json();
  const folder = folders.files?.[0]?.id;
  if (!folder) throw new Error(`Folder "${IMAGE_FOLDER}" was not found in this Google Drive`);

  const since = account.driveSince ? ` and createdTime >= '${account.driveSince.toISOString()}'` : "";
  let pageToken = "";
  do {
    const data: { files?: { id: string; name: string; createdTime: string }[]; nextPageToken?: string } = await (
      await googleFetch(files, {
        q: `'${folder}' in parents and mimeType contains 'image/' and trashed = false${since}`,
        fields: "nextPageToken,files(id,name,createdTime)",
        orderBy: "createdTime",
        pageSize: "200",
        ...(pageToken ? { pageToken } : {}),
      })
    ).json();
    for (const file of data.files ?? []) {
      const sentAt = new Date(file.createdTime);
      const phone = normalizePhone(file.name.split("_")[0], true);
      if (phone) await addImage(phone, file.id, sentAt);
      await save({ driveSince: sentAt });
    }
    pageToken = data.nextPageToken ?? "";
  } while (pageToken);
}

async function addImage(phone: string, fileId: string, sentAt: Date) {
  const near = 5 * 60_000;
  await db().transaction(async (tx) => {
    const [known] = await tx.select({ id: messages.id }).from(messages).where(eq(messages.driveFileId, fileId));
    if (known) return;
    const [patient] = await tx
      .insert(patients)
      .values({ phone, source: "whatsapp", createdAt: sentAt, lastMessageAt: sentAt })
      .onConflictDoUpdate({
        target: patients.phone,
        set: {
          createdAt: sql`least(${patients.createdAt}, excluded.created_at)`,
          lastMessageAt: sql`greatest(${patients.lastMessageAt}, excluded.last_message_at)`,
          ...(wantsFollowUp({ type: "image", reply: "", sentAt }) ? { needsFollowUp: true } : {}),
        },
      })
      .returning({ id: patients.id });
    // The sheet may already have an "[Image received]" row for this photo.
    const [row] = await tx
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(
          eq(messages.patientId, patient.id),
          eq(messages.type, "image"),
          eq(messages.direction, "in"),
          isNull(messages.driveFileId),
          between(messages.sentAt, new Date(sentAt.getTime() - near), new Date(sentAt.getTime() + near)),
        ),
      )
      .orderBy(desc(messages.sentAt))
      .limit(1);
    if (row) await tx.update(messages).set({ driveFileId: fileId }).where(eq(messages.id, row.id));
    else {
      await tx
        .insert(messages)
        .values({ patientId: patient.id, direction: "in", type: "image", body: "[Image received]", driveFileId: fileId, externalId: `drive-${fileId}`, sentAt })
        .onConflictDoNothing({ target: messages.externalId });
    }
  });
}

/** Returns false when a source could not be read. */
async function runSync() {
  const [account] = await db().select().from(googleAccount).where(eq(googleAccount.id, 1));
  if (!account) return true;
  let ok = true;
  const status: SyncStatus = { ...account.status };
  // One source failing must not stop the others.
  for (const [name, sync] of [["sheet", syncSheet], ["calendar", syncCalendar], ["drive", syncDrive]] as const) {
    try {
      await sync(account);
      status[name] = { at: new Date().toISOString() };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Google ${name} sync failed:`, message);
      ok = false;
      status[name] = { at: account.status[name]?.at, error: message.slice(0, 300) };
    }
  }
  await save({ status });
  return ok;
}

const STALE_MS = 60 * 60_000;
/** True when a connected source has not synced for an hour. */
export async function syncIsStale() {
  const [account] = await db().select({ status: googleAccount.status }).from(googleAccount).where(eq(googleAccount.id, 1));
  if (!account) return false;
  return (["sheet", "calendar", "drive"] as const).some((name) => {
    const source = account.status[name];
    // Without any success yet, an error means the setup itself needs attention.
    return source?.at ? Date.now() - Date.parse(source.at) > STALE_MS : Boolean(source?.error);
  });
}

let running: Promise<boolean> | null = null;
/** Joins a sync that is already under way instead of starting a second one. */
export function syncGoogle() {
  running ??= runSync().finally(() => (running = null));
  return running;
}

export function startGoogleWorker() {
  if (!googleConfigured()) return;
  const state = globalThis as unknown as { crmGoogle?: boolean };
  if (state.crmGoogle) return;
  state.crmGoogle = true;
  const tick = async () => {
    const ok = await syncGoogle().catch((err) => {
      console.error("Google sync failed:", err);
      return false;
    });
    setTimeout(tick, ok ? EVERY_MS : AFTER_ERROR_MS).unref();
  };
  setTimeout(tick, 3000).unref();
}
