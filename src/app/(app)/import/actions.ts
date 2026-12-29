"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/action-form";
import { requireAdmin } from "@/lib/auth";
import { readChatSheet } from "@/lib/chat-sheet";
import { syncGoogle } from "@/lib/google-sync";
import { importChats } from "@/lib/import-chats";

export async function syncNow() {
  await requireAdmin();
  await syncGoogle();
  revalidatePath("/", "layout");
}

export async function importSheet(_: FormState, data: FormData): Promise<FormState> {
  await requireAdmin();
  const file = data.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose the CSV file first" };
  const sheet = readChatSheet(await file.text());
  if ("error" in sheet) return { error: sheet.error };
  if (!sheet.chats.length) return { error: `No usable rows found (${sheet.skipped} skipped). Check that the phone numbers and time stamps are complete.` };

  const result = await importChats(sheet.chats);
  revalidatePath("/", "layout");
  return {
    success: `Added ${result.added} messages from ${result.patients} patients. ${result.duplicates} were already here. ${sheet.skipped} rows skipped because the number, message or time was missing.`,
  };
}
