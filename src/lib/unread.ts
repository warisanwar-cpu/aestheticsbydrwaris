import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Messages this user has not opened yet, for one row of `patients`.
 * Everything up to `users.read_from` counts as read: old chats are not "new" for a new user.
 */
export const unreadOf = (userId: number) => sql<number>`(
  select count(*) from messages m where m.patient_id = patients.id and m.direction = 'in' and m.id > greatest(
    (select read_from from users where id = ${userId}),
    coalesce((select r.message_id from chat_reads r where r.user_id = ${userId} and r.patient_id = patients.id), 0)
  ))`.mapWith(Number);

/** How many chats have something new for this user. */
export async function countUnread(userId: number) {
  const { rows } = await db().execute<{ n: number }>(sql`
    select count(*)::int as n from (
      select patient_id, max(id) as last from messages
      where direction = 'in' and id > (select read_from from users where id = ${userId}) group by 1
    ) m left join chat_reads r on r.patient_id = m.patient_id and r.user_id = ${userId}
    where m.last > coalesce(r.message_id, 0)`);
  return rows[0].n;
}
