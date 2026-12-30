import { QuickForm } from "@/components/quick-form";
import { count, eq, isNotNull, max } from "drizzle-orm";
import { FileUp, RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PageHeader, Section } from "@/components/ui";
import { db } from "@/db";
import { appointments, googleAccount, messages } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { googleConfigured } from "@/lib/google";
import { formatDateTime } from "@/lib/time";
import { importSheet, syncNow } from "./actions";

export const metadata: Metadata = { title: "Google data" };

const results: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Google is connected. The first sync is running and can take a few minutes." },
  cancelled: { ok: false, text: "Google was not connected. Please try again." },
  permissions: { ok: false, text: "The CRM needs all three permissions. Connect again and tick every box." },
  failed: { ok: false, text: "Google refused the connection. Check the client ID and secret, then try again." },
};

export default async function GoogleDataPage({ searchParams }: PageProps<"/import">) {
  await requireAdmin();
  const { google } = await searchParams;
  const result = typeof google === "string" ? results[google] : undefined;
  const [[account], [chats], [bookings], [photos]] = await Promise.all([
    db().select({ status: googleAccount.status }).from(googleAccount).where(eq(googleAccount.id, 1)),
    db().select({ n: count(), last: max(messages.sentAt) }).from(messages),
    db().select({ n: count() }).from(appointments).where(isNotNull(appointments.googleEventId)),
    db().select({ n: count() }).from(messages).where(isNotNull(messages.driveFileId)),
  ]);
  const sources = [
    { key: "sheet", name: "Chats from Google Sheets", n: chats.n, unit: "messages" },
    { key: "calendar", name: "Bookings from Google Calendar", n: bookings.n, unit: "bookings" },
    { key: "drive", name: "Photos from Google Drive", n: photos.n, unit: "photos" },
  ] as const;

  return (
    <>
      <PageHeader title="Google data" />
      <div className="max-w-2xl space-y-6">
        {result && (
          <p role="status" className={`rounded-2xl border px-4 py-3 text-sm ${result.ok ? "border-green-300 bg-green-50 text-green-900" : "border-red-300 bg-red-50 text-red-900"}`}>
            {result.text}
          </p>
        )}
        <Section title="Google sync" icon={RefreshCw} tone="blue">
          <ul className="divide-y divide-line">
            {sources.map(({ key, name, n, unit }) => {
              const status = account?.status[key];
              return (
                <li key={key} className="flex flex-wrap justify-between gap-x-4 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold">{name}</p>
                    <p className="text-muted">
                      {status?.at ? `Last synced ${formatDateTime(new Date(status.at))}` : account ? "First sync not finished yet" : "Not connected"}
                    </p>
                    {status?.error && <p className="break-words text-red-700">{status.error}</p>}
                  </div>
                  <p className="tabular-nums">{n.toLocaleString("en")} {unit}</p>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3 border-t border-line p-4">
            {googleConfigured() ? (
              <>
                {/* A plain link: this leaves the app for Google's sign-in page. */}
                <a href="/api/google/connect" className={account ? "btn" : "btn-primary"}>{account ? "Connect again" : "Connect Google"}</a>
                {account && <QuickForm action={syncNow} done="Google data checked"><button className="btn-primary">Sync now</button></QuickForm>}
                <p className="text-sm text-muted">Read-only. Updates every minute.</p>
              </>
            ) : (
              <p className="text-sm text-muted">Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the server settings first.</p>
            )}
          </div>
        </Section>

        <Section title="Upload chats as a file" icon={FileUp} tone="green">
          <div className="space-y-4 p-4 text-sm">
            <p>
              Only needed without Google sync. In the &quot;Ai Chat History&quot; sheet choose File, Download, Comma Separated Values (.csv), then select that file here. Repeating it does not create duplicates.
            </p>
            <ActionForm action={importSheet} submit="Import chats">
              <input className="input" type="file" name="file" accept=".csv,text/csv" aria-label="CSV file" required />
            </ActionForm>
            {chats.last && <p className="text-muted">The latest message is from {formatDateTime(chats.last)}.</p>}
          </div>
        </Section>
      </div>
    </>
  );
}
