import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { INQUIRIES, inquiryOf, type Inquiry } from "./ai-labels";
import { clinicDay, dayRange, shiftDay } from "./time";

async function rows<T>(query: SQL): Promise<T[]> {
  return (await db().execute(query)).rows as T[];
}

export type Count = { key: string; n: number };

/** The last `days` clinic days, today included. */
function lastDays(days: number) {
  const today = clinicDay();
  return {
    from: sql`${dayRange(shiftDay(today, 1 - days)).start.toISOString()}::timestamptz`,
    to: sql`${dayRange(today).end.toISOString()}::timestamptz`,
  };
}

/** Patients who wrote in the period. */
const activeChats = (from: SQL, to: SQL) =>
  sql`select distinct patient_id from messages where direction = 'in' and sent_at >= ${from} and sent_at < ${to}`;

function loadTrend(from: SQL, to: SQL, unit: "day" | "week") {
  const bucket = (column: SQL) => sql`date_trunc(${sql.raw(`'${unit}'`)}, (${column}) at time zone 'Asia/Karachi')`;
  return rows<{ day: string; chats: number; visits: number }>(sql`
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
    from span left join chats using (d) left join visits using (d) order by span.d`);
}

/** The few charts on the dashboard of admins and doctors. */
export async function loadOverview(days: number) {
  const { from, to } = lastDays(days);
  const active = activeChats(from, to);
  const [trend, outcomes, treatments, interest, first] = await Promise.all([
    loadTrend(from, to, "day"),
    // Only visits whose time has come: later today is not "not marked yet".
    rows<Count>(sql`select status as key, count(*)::int as n from appointments where starts_at >= ${from} and starts_at < now() group by 1`),
    rows<Count>(sql`select t as key, count(*)::int as n from insights, unnest(treatments) t where patient_id in (${active}) group by 1 order by 2 desc, 1 limit 7`),
    rows<Count>(sql`select interest as key, count(*)::int as n from insights where interest is not null and patient_id in (${active}) group by 1`),
    rows<Count>(sql`select treatments[1] as key, count(*)::int as n from insights where cardinality(treatments) > 0 and patient_id in (${active}) group by 1`),
  ]);
  const inquiries = (Object.keys(INQUIRIES) as Inquiry[])
    .map((inquiry) => ({ inquiry, n: first.filter((row) => inquiryOf([row.key]) === inquiry).reduce((sum, row) => sum + row.n, 0) }))
    .sort((a, b) => b.n - a.n);
  return { trend, outcomes, treatments, interest, inquiries };
}

/** Bookings still to come today and in the six days after, by confirmation call. */
export function loadWeekAhead() {
  const today = clinicDay();
  const end = sql`${dayRange(shiftDay(today, 6)).end.toISOString()}::timestamptz`;
  return rows<{ day: string; confirmed: number; to_call: number }>(sql`
    select to_char(d, 'YYYY-MM-DD') as day,
      (count(a.id) filter (where a.call_result = 'confirmed'))::int as confirmed,
      (count(a.id) filter (where a.call_result is distinct from 'confirmed'))::int as to_call
    from generate_series(${today}::timestamp, ${today}::timestamp + interval '6 days', interval '1 day') d
    left join appointments a on date_trunc('day', a.starts_at at time zone 'Asia/Karachi') = d
      and a.status = 'scheduled' and a.starts_at >= now() and a.starts_at < ${end}
    group by d order by d`);
}

/** Money received in the period, and what patients still owe. */
export async function loadMoney(days: number) {
  const { from, to } = lastDays(days);
  const [byProcedure, dues] = await Promise.all([
    rows<Count>(sql`
      select coalesce(pr.name, 'Consultation or other') as key, sum(pay.amount)::float8 as n
      from payments pay left join procedures pr on pr.id = pay.procedure_id
      where pay.paid_at >= ${from} and pay.paid_at < ${to} group by 1 order by 2 desc, 1`),
    rows<{ id: number; name: string | null; phone: string | null; due: number; total: number }>(sql`
      select p.id, p.name, p.phone, sum(d.due)::float8 as due, (sum(sum(d.due)) over ())::float8 as total
      from patients p join (
        select pr.patient_id, pr.price - coalesce((select sum(amount) from payments where procedure_id = pr.id), 0) as due
        from procedures pr where pr.price is not null and pr.status <> 'stopped'
      ) d on d.patient_id = p.id and d.due > 0
      group by p.id order by due desc, p.id limit 10`),
  ]);
  return { byProcedure, received: byProcedure.reduce((sum, row) => sum + row.n, 0), dues, due: dues[0]?.total ?? 0 };
}

/** Patients who want to book but have not. */
export async function countHotLeads() {
  const [row] = await rows<{ n: number }>(sql`
    select count(*)::int as n from patients p join insights i on i.patient_id = p.id
    where i.interest = 'hot' and p.stage in ('lead', 'no_show') and p.last_message_at > now() - interval '30 days'`);
  return row.n;
}

/** Everything the Reports page shows for the last `days` days, today included. */
export async function loadReport(days: number) {
  const { from, to } = lastDays(days);
  const unit = days > 90 ? "week" : "day";
  // Columns need fewer, wider steps than a line.
  const wide = days <= 7 ? "day" : days <= 90 ? "week" : "month";
  const period = (column: SQL) => sql`date_trunc(${sql.raw(`'${wide}'`)}, (${column}) at time zone 'Asia/Karachi')`;
  const booked = sql`select distinct patient_id from appointments where patient_id is not null and starts_at >= ${from} and starts_at < ${to}`;
  const active = activeChats(from, to);

  const [trend, [totals], outcomes, sources, treatments, topics, interest, hours, [pending], hotLeads, outcomeTrend, bookedTreatments, visitHours, profile] = await Promise.all([
    loadTrend(from, to, unit),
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
      where (i.patient_id is null and (p.last_message_at is not null or exists (select 1 from appointments a where a.patient_id = p.id)))
        or i.analysed_until < p.last_message_at or i.stale`),
    rows<{ id: number; name: string | null; phone: string | null; summary: string; total: number }>(sql`
      select p.id, p.name, p.phone, i.summary, (count(*) over ())::int as total
      from patients p join insights i on i.patient_id = p.id
      where i.interest = 'hot' and i.summary is not null and p.stage in ('lead', 'no_show') and p.id in (${active})
      order by p.last_message_at desc limit 10`),
    rows<{ day: string; came: number; scheduled: number; no_show: number; cancelled: number }>(sql`
      with span as (
        select generate_series(${period(from)}, ${period(sql`${to} - interval '1 second'`)}, ${sql.raw(`'1 ${wide}'`)}::interval) as d
      )
      select to_char(span.d, 'YYYY-MM-DD') as day,
        (count(a.id) filter (where a.status in ('arrived', 'visited')))::int as came,
        (count(a.id) filter (where a.status = 'scheduled'))::int as scheduled,
        (count(a.id) filter (where a.status = 'no_show'))::int as no_show,
        (count(a.id) filter (where a.status = 'cancelled'))::int as cancelled
      from span left join appointments a on ${period(sql`a.starts_at`)} = span.d and a.starts_at >= ${from} and a.starts_at < ${to}
      group by span.d order by span.d`),
    rows<Count>(sql`select t as key, count(*)::int as n from insights, unnest(treatments) t where patient_id in (${booked}) group by 1 order by 2 desc, 1 limit 10`),
    rows<{ weekday: number; slot: number; n: number }>(sql`
      select extract(isodow from starts_at at time zone 'Asia/Karachi')::int as weekday,
        floor(extract(hour from starts_at at time zone 'Asia/Karachi') / 2)::int as slot, count(*)::int as n
      from appointments where status <> 'cancelled' and starts_at >= ${from} and starts_at < ${to} group by 1, 2`),
    rows<Count & { kind: "gender" | "city" | "age" }>(sql`
      with people as (select p.*, i.details from patients p left join insights i on i.patient_id = p.id where p.id in (${active} union ${booked}))
      select 'gender' as kind, gender as key, count(*)::int as n from people where gender is not null group by 2
      union all select 'city', initcap(trim(city)), count(*)::int from people where city is not null group by 2
      union all select 'age', k, count(*)::int from (
        select case when age is not null then (age / 10 * 10)::text || 's' else substring(details->>'ageRange' from '^([1-9]0)s') || 's' end as k from people
      ) ages where k is not null group by 2
      order by 3 desc, 2`),
  ]);
  return { unit, trend, totals, outcomes, sources, treatments, topics, interest, hours, pending: pending.n, hotLeads, wide, outcomeTrend, bookedTreatments, visitHours, profile };
}
