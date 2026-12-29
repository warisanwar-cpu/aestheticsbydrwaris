import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { clinicDay, dayRange, shiftDay } from "./time";

async function rows<T>(query: SQL): Promise<T[]> {
  return (await db().execute(query)).rows as T[];
}

export type Count = { key: string; n: number };

/** Everything the Reports page shows for the last `days` days, today included. */
export async function loadReport(days: number) {
  const today = clinicDay();
  const firstDay = shiftDay(today, 1 - days);
  const from = sql`${dayRange(firstDay).start.toISOString()}::timestamptz`;
  const to = sql`${dayRange(today).end.toISOString()}::timestamptz`;
  const unit = days > 90 ? "week" : "day";
  const bucket = (column: SQL) => sql`date_trunc(${sql.raw(`'${unit}'`)}, (${column}) at time zone 'Asia/Karachi')`;
  // Chats that were active in the period, with what Gemini found in them.
  const active = sql`select distinct patient_id from messages where direction = 'in' and sent_at >= ${from} and sent_at < ${to}`;

  const [trend, [totals], outcomes, sources, treatments, topics, interest, hours, [pending], hotLeads] = await Promise.all([
    rows<{ day: string; chats: number; visits: number }>(sql`
      with span as (
        select generate_series(${bucket(from)}, ${bucket(sql`${to} - interval '1 second'`)}, ${sql.raw(`'1 ${unit}'`)}::interval) as d
      ), chats as (
        select ${bucket(sql`sent_at`)} as d, count(distinct patient_id)::int as n
        from messages where direction = 'in' and sent_at >= ${from} and sent_at < ${to} group by 1
      ), visits as (
        select ${bucket(sql`starts_at`)} as d, count(*)::int as n
        from appointments where status <> 'cancelled' and starts_at >= ${from} and starts_at < ${to} group by 1
      )
      select to_char(span.d, 'YYYY-MM-DD') as day, coalesce(chats.n, 0) as chats, coalesce(visits.n, 0) as visits
      from span left join chats using (d) left join visits using (d) order by span.d`),
    rows<{ chats: number; new_patients: number; booked: number; visited: number }>(sql`
      with fresh as (select id from patients where created_at >= ${from} and created_at < ${to})
      select
        (select count(*)::int from (${active}) a) as chats,
        count(*)::int as new_patients,
        (count(*) filter (where exists (select 1 from appointments a where a.patient_id = fresh.id)))::int as booked,
        (count(*) filter (where exists (select 1 from appointments a where a.patient_id = fresh.id and a.status in ('arrived', 'visited'))))::int as visited
      from fresh`),
    rows<Count>(sql`select status as key, count(*)::int as n from appointments where starts_at >= ${from} and starts_at < ${to} group by 1`),
    rows<Count>(sql`select source as key, count(*)::int as n from patients where created_at >= ${from} and created_at < ${to} group by 1 order by 2 desc`),
    rows<Count>(sql`select t as key, count(*)::int as n from insights, unnest(treatments) t where patient_id in (${active}) group by 1 order by 2 desc, 1 limit 10`),
    rows<Count>(sql`select t as key, count(*)::int as n from insights, unnest(topics) t where patient_id in (${active}) group by 1 order by 2 desc, 1`),
    rows<Count>(sql`select interest as key, count(*)::int as n from insights where interest is not null and patient_id in (${active}) group by 1`),
    rows<{ weekday: number; slot: number; n: number }>(sql`
      select extract(isodow from sent_at at time zone 'Asia/Karachi')::int as weekday,
        floor(extract(hour from sent_at at time zone 'Asia/Karachi') / 2)::int as slot, count(*)::int as n
      from messages where direction = 'in' and sent_at >= ${from} and sent_at < ${to} group by 1, 2`),
    rows<{ n: number }>(sql`
      select count(*)::int as n from patients p left join insights i on i.patient_id = p.id
      where p.last_message_at is not null and (i.patient_id is null or i.analysed_until < p.last_message_at)`),
    rows<{ id: number; name: string | null; phone: string | null; summary: string; total: number }>(sql`
      select p.id, p.name, p.phone, i.summary, (count(*) over ())::int as total
      from patients p join insights i on i.patient_id = p.id
      where i.interest = 'hot' and i.summary is not null and p.stage in ('lead', 'no_show') and p.id in (${active})
      order by p.last_message_at desc limit 10`),
  ]);
  return { unit, trend, totals, outcomes, sources, treatments, topics, interest, hours, pending: pending.n, hotLeads };
}
