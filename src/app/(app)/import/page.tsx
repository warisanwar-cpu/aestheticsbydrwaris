import { count, max } from "drizzle-orm";
import { FileUp } from "lucide-react";
import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PageHeader, Section } from "@/components/ui";
import { db } from "@/db";
import { messages } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/time";
import { importSheet } from "./actions";

export const metadata: Metadata = { title: "Import chats" };

export default async function ImportPage() {
  await requireAdmin();
  const [total] = await db().select({ n: count(), last: max(messages.sentAt) }).from(messages);
  return (
    <>
      <PageHeader title="Import old chats" />
      <div className="max-w-2xl">
        <Section title="From Google Sheets" icon={FileUp} tone="green">
          <div className="space-y-4 p-4 text-sm">
            <ol className="list-decimal space-y-1 pl-5">
              <li>Open the &quot;Ai Chat History&quot; sheet in Google Sheets.</li>
              <li>Choose File, Download, Comma Separated Values (.csv).</li>
              <li>Select that file here. Repeating an import does not create duplicates.</li>
            </ol>
            <ActionForm action={importSheet} submit="Import chats">
              <input className="input" type="file" name="file" accept=".csv,text/csv" aria-label="CSV file" required />
            </ActionForm>
            <p className="text-muted">
              The CRM has {total.n.toLocaleString("en")} messages{total.last ? `. The latest is from ${formatDateTime(total.last)}.` : "."}
            </p>
          </div>
        </Section>
      </div>
    </>
  );
}
