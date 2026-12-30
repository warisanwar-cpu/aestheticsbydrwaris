import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { messages, patients } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { readsChats } from "@/lib/roles";
import { formatPhone } from "@/lib/phone";
import { dataVersion } from "@/lib/version";

// Changes when a new version of the CRM is deployed.
const STARTED = Date.now();

/** Open pages ask for this every few seconds to know when to update and which message just came. */
export async function GET() {
  const user = await getUser();
  if (!user) return new Response("Sign in first", { status: 401 });
  const [version, recent] = await Promise.all([
    dataVersion(),
    // Doctors do not read chats, so they get no message popups.
    !readsChats(user.role) ? [] : db()
      .select({ id: messages.id, patientId: messages.patientId, body: sql<string>`left(${messages.body}, 120)`, name: patients.name, phone: patients.phone })
      .from(messages)
      .innerJoin(patients, eq(patients.id, messages.patientId))
      // The newest ids only, and nothing that was sent long ago: an import of old chats is not news.
      .where(and(eq(messages.direction, "in"), sql`${messages.id} > (select coalesce(max(id), 0) - 50 from messages)`, sql`${messages.sentAt} > now() - interval '15 minutes'`))
      .orderBy(desc(messages.id))
      .limit(5),
  ]);
  const latest = recent.map(({ name, phone, ...row }) => ({ ...row, from: name ?? formatPhone(phone) }));
  return Response.json({ version, started: STARTED, latest }, { headers: { "cache-control": "no-store" } });
}
