import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/** A value that changes whenever patient data changes. */
export async function dataVersion() {
  // Postgres counts writes per table, but can report them a few seconds late.
  // The newest ids make new messages and bookings show at once.
  const { rows } = await db().execute<{ version: string }>(sql`
    select concat_ws('-',
      (select max(id) from messages), (select max(id) from appointments), (select max(id) from patients), (select max(id) from chat_requests),
      (select sum(n_tup_ins + n_tup_upd + n_tup_del) from pg_stat_user_tables
        where relname in ('patients', 'messages', 'appointments', 'insights', 'notes', 'procedures', 'payments', 'prescriptions', 'chat_requests', 'settings'))) as version`);
  return rows[0].version;
}
