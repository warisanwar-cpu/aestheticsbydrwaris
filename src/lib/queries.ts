import "server-only";
import { and, asc, desc, eq, getTableColumns, gte, inArray, isNull, lt, min, ne, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { appointments, insights, messages, patients, payments, procedures, users } from "@/db/schema";
import { INQUIRIES, INTERESTS, type Inquiry, type Interest } from "./ai-labels";

// Written out in full: Drizzle would shorten the column names here.
const paid = sql<number>`coalesce((select sum(p.amount) from payments p where p.appointment_id = appointments.id), 0)`.mapWith(Number);

const marker = alias(users, "marker");

export function listAppointments(where: SQL | undefined, order: "asc" | "desc" | SQL = "asc", limit = 200, offset = 0) {
  return db()
    .select({ ...getTableColumns(appointments), phone: patients.phone, city: patients.city, caller: users.name, marker: marker.name, paid })
    .from(appointments)
    .leftJoin(patients, eq(patients.id, appointments.patientId))
    .leftJoin(users, eq(users.id, appointments.calledBy))
    .leftJoin(marker, eq(marker.id, appointments.markedBy))
    .where(where)
    .orderBy(order === "asc" ? asc(appointments.startsAt) : order === "desc" ? desc(appointments.startsAt) : order, asc(appointments.id))
    .limit(limit)
    .offset(offset);
}

/** Coming bookings that staff still have to confirm by phone. */
export const toCall = () =>
  and(
    eq(appointments.status, "scheduled"),
    gte(appointments.startsAt, new Date()),
    or(isNull(appointments.callResult), ne(appointments.callResult, "confirmed")),
    // Sessions are planned months ahead, so call shortly before each one.
    or(isNull(appointments.procedureId), lt(appointments.startsAt, new Date(Date.now() + 3 * 86_400_000))),
  );

/** Which inquiries to show: `type` is a treatment group, `interest` how keen the patient is. */
export function inquiryFilter(params: Record<string, string | string[] | undefined>) {
  const type = (Object.keys(INQUIRIES) as Inquiry[]).find((key) => key === params.type) ?? null;
  const interest = (Object.keys(INTERESTS) as Interest[]).find((key) => key === params.interest) ?? null;
  const where = and(
    type ? inArray(sql`${insights.treatments}[1]`, INQUIRIES[type].treatments) : undefined,
    interest ? eq(insights.interest, interest) : undefined,
  );
  return { type, interest, where };
}

/** Everything about one patient's money and treatment, oldest first. */
export async function loadCare(patientId: number) {
  const [plans, paid] = await Promise.all([
    db().select().from(procedures).where(eq(procedures.patientId, patientId)).orderBy(asc(procedures.createdAt), asc(procedures.id)),
    db()
      .select({ ...getTableColumns(payments), receiver: users.name, procedure: procedures.name })
      .from(payments)
      .leftJoin(users, eq(users.id, payments.receivedBy))
      .leftJoin(procedures, eq(procedures.id, payments.procedureId))
      .where(eq(payments.patientId, patientId))
      .orderBy(asc(payments.paidAt), asc(payments.id)),
  ]);
  const sum = (rows: { amount: number }[]) => rows.reduce((total, row) => total + row.amount, 0);
  const withMoney = plans.map((plan) => {
    const received = sum(paid.filter((row) => row.procedureId === plan.id));
    return { ...plan, received, due: plan.price === null || plan.status === "stopped" ? 0 : Math.max(plan.price - received, 0) };
  });
  return { procedures: withMoney, payments: paid, received: sum(paid), due: withMoney.reduce((total, plan) => total + plan.due, 0) };
}
export type Care = Awaited<ReturnType<typeof loadCare>>;

/** When the client and the assistant wrote for the first and last time. */
export async function chatTimes(patientId: number) {
  const at = (direction: "in" | "out") => sql`max(${messages.sentAt}) filter (where ${messages.direction} = ${direction})`.mapWith(messages.sentAt);
  const [row] = await db()
    .select({ first: min(messages.sentAt), lastClient: at("in"), lastAssistant: at("out") })
    .from(messages)
    .where(eq(messages.patientId, patientId));
  return row;
}

export type Kind = "inquiry" | "client" | "patient";
/**
 * A message makes someone an inquiry, real interest (judged by Gemini) or being added by staff
 * makes them a client, and a booked appointment makes them a patient. Needs `insights` joined.
 */
export const kind = sql<Kind>`case
  when exists (select 1 from appointments a where a.patient_id = patients.id and a.status in ('scheduled', 'arrived', 'visited')) then 'patient'
  when insights.interest in ('hot', 'warm') or patients.source in ('manual', 'walk_in') then 'client'
  else 'inquiry' end`;

/** Lives outside Lahore; the same check as `fromAway`. */
export const isFromAway = sql`(trim(${patients.city}) <> '' and ${patients.city} !~* 'lahore|\\ylhr\\y|لاہور')`;

/** Medicines written before, most used first, to suggest while typing. */
export async function listMedicines() {
  const { rows } = await db().execute<{ name: string }>(sql`
    select m ->> 'name' as name from prescriptions, jsonb_array_elements(medicines) m
    group by 1 order by count(*) desc, 1 limit 300`);
  return rows.map((row) => row.name);
}

/** Newest first. */
export function listMessages(patientId: number, limit = 200) {
  return db()
    .select()
    .from(messages)
    .where(eq(messages.patientId, patientId))
    .orderBy(desc(messages.sentAt), desc(messages.id))
    .limit(limit);
}
