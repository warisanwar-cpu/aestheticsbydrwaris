"use server";

import { and, asc, eq, gte, inArray, lt, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { db } from "@/db";
import { appointments, chatRequests, notes, patients, payments, prescriptions, procedures, sessions, settings, users } from "@/db/schema";
import { destroySession, requireAdmin, requireChats, requirePrescriber, requireUser, signOutOthers } from "@/lib/auth";
import { reanalyse } from "@/lib/insights";
import { closedReason, nextOpenDay, type Clinic } from "@/lib/clinic";
import { hashPassword, verifyPassword } from "@/lib/password.mjs";
import { getClinic } from "@/lib/settings";
import { normalizePhone } from "@/lib/phone";
import { refreshStage } from "@/lib/stage";
import { clinicDay, dayRange, parseClinicDateTime, isDay, REPEATS, sessionDates, type Repeat } from "@/lib/time";

const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim().slice(0, 5000);
const id = (data: FormData, key = "id") => {
  const value = Number(data.get(key));
  if (!Number.isInteger(value) || value < 1) throw new Error("Invalid id");
  return value;
};
const refresh = () => revalidatePath("/", "layout");
const isDuplicate = (err: unknown) => {
  const error = err as { code?: string; cause?: { code?: string } };
  return (error.cause?.code ?? error.code) === "23505";
};

function patientFields(data: FormData) {
  const phone = normalizePhone(text(data, "phone"));
  if (!phone) return { error: "Enter a valid phone number, e.g. 03001234567" };
  const name = text(data, "name");
  const ageText = text(data, "age");
  const age = ageText ? Number(ageText) : null;
  if (age !== null && (!Number.isInteger(age) || age < 0 || age > 120)) {
    return { error: "Enter a valid age" };
  }
  return {
    values: {
      phone,
      // WhatsApp clients often have no name yet; their other details can still be saved.
      name: name || null,
      age,
      gender: text(data, "gender") || null,
      treatment: text(data, "treatment") || null,
      city: text(data, "city") || null,
      concern: text(data, "concern") || null,
      medicalHistory: text(data, "medicalHistory") || null,
    },
  };
}

type VisitStatus = (typeof appointments.status.enumValues)[number];
/** A new status, who set it, and for someone who came today also the time. */
const marked = (status: VisitStatus, userId: number) => ({
  status,
  markedBy: userId,
  arrivedAt:
    status === "arrived" || status === "visited"
      ? sql`coalesce(${appointments.arrivedAt}, case when (${appointments.startsAt} at time zone 'Asia/Karachi')::date = (now() at time zone 'Asia/Karachi')::date then now() end)`
      : null,
});

/** Checks in today's booking, or records a walk-in when there is none. */
async function checkIn(patientId: number, userId: number) {
  const { start, end } = dayRange(clinicDay());
  await db().transaction(async (tx) => {
    // Locking the patient stops a double click from adding two walk-ins.
    const [patient] = await tx.select().from(patients).where(eq(patients.id, patientId)).for("update");
    if (!patient) return;
    const today = await tx
      .select({ id: appointments.id, status: appointments.status })
      .from(appointments)
      .where(and(eq(appointments.patientId, patientId), gte(appointments.startsAt, start), lt(appointments.startsAt, end)))
      .orderBy(asc(appointments.startsAt));
    if (today.some((row) => row.status === "arrived")) return;
    const booked = today.find((row) => row.status === "scheduled");
    if (booked) {
      await tx.update(appointments).set(marked("arrived", userId)).where(eq(appointments.id, booked.id));
      return;
    }
    const now = new Date();
    await tx.insert(appointments).values({
      patientId,
      bookedName: patient.name ?? "Unknown",
      treatment: patient.treatment,
      startsAt: now,
      endsAt: new Date(now.getTime() + 30 * 60_000),
      status: "arrived",
      arrivedAt: now,
      markedBy: userId,
      walkIn: true,
    });
  });
  await refreshStage(patientId, { reopen: true });
  await reanalyse(patientId);
}

export async function markArrived(data: FormData) {
  const user = await requireUser();
  await checkIn(id(data), user.id);
  refresh();
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function createPatient(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const { values, error } = patientFields(data);
  if (!values) return { error };
  if (!values.name) return { error: "Enter the client's name" };
  const walkIn = data.get("walkIn") === "on";
  const [created] = await db()
    .insert(patients)
    .values({ ...values, source: walkIn ? "walk_in" : "manual" })
    .onConflictDoNothing({ target: patients.phone })
    .returning({ id: patients.id });
  if (!created) {
    return { error: "A client with this phone number already exists. Search for it on the Clients page." };
  }
  if (walkIn) await checkIn(created.id, user.id);
  refresh();
  redirect(`/patients/${created.id}`);
}

export async function updatePatient(patientId: number, _: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const { values, error } = patientFields(data);
  if (!values) return { error };
  try {
    await db().update(patients).set(values).where(eq(patients.id, patientId));
  } catch (err) {
    if (isDuplicate(err)) return { error: "Another client already has this phone number" };
    throw err;
  }
  await reanalyse(patientId);
  refresh();
  return { success: "Details saved" };
}

export async function markFollowedUp(data: FormData) {
  await requireChats();
  await db().update(patients).set({ needsFollowUp: false }).where(eq(patients.id, id(data)));
  refresh();
}

export async function toggleClosed(data: FormData) {
  await requireUser();
  const patientId = id(data);
  if (data.get("closed") === "true") {
    await db()
      .update(patients)
      .set({ stage: "closed", needsFollowUp: false })
      .where(eq(patients.id, patientId));
  } else {
    await refreshStage(patientId, { reopen: true });
  }
  refresh();
}

export async function addNote(patientId: number, _: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const body = text(data, "body");
  if (!body) return { error: "Write a note first" };
  await db().insert(notes).values({ patientId, authorId: user.id, body });
  await reanalyse(patientId);
  refresh();
  return { success: "Note saved" };
}

async function nextSession(procedureId: number) {
  const [row] = await db().select({ last: max(appointments.sessionNo) }).from(appointments).where(eq(appointments.procedureId, procedureId));
  return (row.last ?? 0) + 1;
}

export async function addAppointment(patientId: number, _: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const startsAt = parseClinicDateTime(text(data, "startsAt"));
  if (!startsAt) return { error: "Choose a date and time" };
  const [patient] = await db().select().from(patients).where(eq(patients.id, patientId));
  if (!patient) return { error: "Client not found" };
  const visited = data.get("visited") === "on";
  const [plan] = data.get("procedureId")
    ? await db().select().from(procedures).where(and(eq(procedures.id, id(data, "procedureId")), eq(procedures.patientId, patientId)))
    : [];
  if (visited && startsAt > new Date()) return { error: "A visit that already happened cannot be in the future" };
  if (!visited && startsAt > new Date()) {
    const closed = closedReason(startsAt, await getClinic());
    if (closed) return { error: closed };
  }
  await db().insert(appointments).values({
    patientId,
    ...(plan && { procedureId: plan.id, sessionNo: await nextSession(plan.id), doctor: plan.doctor }),
    status: visited ? "visited" : "scheduled",
    markedBy: visited ? user.id : null,
    bookedName: patient.name ?? "Unknown",
    treatment: plan?.name ?? (text(data, "treatment") || patient.treatment),
    startsAt,
    endsAt: new Date(startsAt.getTime() + 30 * 60_000),
  });
  await refreshStage(patientId, { reopen: true });
  await reanalyse(patientId);
  refresh();
  return { success: visited ? "Visit added" : "Appointment added" };
}

export async function setAppointmentStatus(data: FormData) {
  const user = await requireUser();
  const status = appointments.status.enumValues.find((value) => value === data.get("status"));
  if (!status) throw new Error("Invalid status");
  const [row] = await db()
    .update(appointments)
    .set(marked(status, user.id))
    .where(eq(appointments.id, id(data)))
    .returning({ patientId: appointments.patientId });
  if (row?.patientId) {
    await refreshStage(row.patientId);
    await reanalyse(row.patientId);
  }
  refresh();
}

export async function recordCall(data: FormData) {
  const user = await requireUser();
  await db()
    .update(appointments)
    .set({ callResult: data.get("result") === "confirmed" ? "confirmed" : "no_answer", calledAt: new Date(), calledBy: user.id })
    .where(and(eq(appointments.id, id(data)), eq(appointments.status, "scheduled")));
  refresh();
}

export async function markMany(data: FormData): Promise<FormState> {
  const user = await requireUser();
  const status = data.get("status") === "visited" ? "visited" : "no_show";
  const ids = data.getAll("ids").map(Number).filter((value) => Number.isInteger(value) && value > 0);
  if (!ids.length) return { error: "Tick at least one appointment first" };
  const rows = await db()
    .update(appointments)
    .set(marked(status, user.id))
    // Skips anything a colleague marked in the meantime.
    .where(and(inArray(appointments.id, ids), inArray(appointments.status, ["scheduled", "arrived"])))
    .returning({ patientId: appointments.patientId });
  for (const patientId of new Set(rows.map((row) => row.patientId))) {
    if (!patientId) continue;
    await refreshStage(patientId);
    await reanalyse(patientId);
  }
  refresh();
  return { success: `${rows.length} marked as ${status === "visited" ? "visited" : "no-show"}` };
}

export async function saveVisit(visitId: number, _: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const status = appointments.status.enumValues.find((value) => value === data.get("status"));
  if (!status) return { error: "Choose a status" };
  const [visit] = await db().select().from(appointments).where(eq(appointments.id, visitId));
  if (!visit) return { error: "This visit no longer exists" };

  // Google Calendar decides the time of its own bookings.
  const startsAt = visit.googleEventId ? visit.startsAt : parseClinicDateTime(text(data, "startsAt"));
  if (!startsAt) return { error: "Choose a date and time" };
  if (startsAt > new Date() && startsAt.getTime() !== visit.startsAt.getTime() && !visit.googleEventId) {
    const closed = closedReason(startsAt, await getClinic());
    if (closed) return { error: closed };
  }
  const callResult = appointments.callResult.enumValues.find((value) => value === data.get("callResult")) ?? null;
  await db()
    .update(appointments)
    .set({
      ...(status !== visit.status && marked(status, user.id)),
      ...(callResult !== visit.callResult && { callResult, calledAt: callResult && new Date(), calledBy: callResult && user.id }),
      startsAt,
      endsAt: new Date(startsAt.getTime() + visit.endsAt.getTime() - visit.startsAt.getTime()),
      doctor: text(data, "doctor") || null,
      treatmentDone: text(data, "treatmentDone") || null,
      visitNotes: text(data, "visitNotes") || null,
    })
    .where(eq(appointments.id, visitId));
  if (visit.patientId) {
    await refreshStage(visit.patientId);
    await reanalyse(visit.patientId);
  }
  refresh();
  return { success: "Visit saved" };
}

const MAX_PKR = 100_000_000;
/** A whole number of rupees; undefined when it is not valid. */
function rupees(data: FormData, key: string) {
  const value = text(data, key).replaceAll(",", "");
  return /^\d{1,9}$/.test(value) && Number(value) <= MAX_PKR ? Number(value) : undefined;
}

export async function addProcedure(patientId: number, _: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = text(data, "procedure");
  if (!name) return { error: "Enter the procedure" };
  const price = text(data, "price") ? rupees(data, "price") : null;
  if (price === undefined) return { error: "Enter a valid price" };
  const count = Number(data.get("sessions"));
  if (!Number.isInteger(count) || count < 1 || count > 50) return { error: "Sessions must be between 1 and 50" };
  const first = parseClinicDateTime(text(data, "firstAt"));
  if (!first) return { error: "Choose the date and time of the first session" };
  const clinic = await getClinic();
  const closed = first > new Date() && closedReason(first, clinic);
  if (closed) return { error: closed };
  const repeat = (Object.keys(REPEATS) as Repeat[]).find((key) => key === data.get("repeat")) ?? "1w";

  const [patient] = await db().select().from(patients).where(eq(patients.id, patientId));
  if (!patient) return { error: "Client not found" };
  const [came] = await db()
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.patientId, patientId), inArray(appointments.status, ["arrived", "visited"])))
    .limit(1);
  if (!came) return { error: "A procedure can be added once the client has visited" };

  const doctor = text(data, "doctor") || null;
  await db().transaction(async (tx) => {
    const [plan] = await tx
      .insert(procedures)
      .values({ patientId, name, doctor, price, notes: text(data, "procedureNotes") || null, createdBy: user.id })
      .returning({ id: procedures.id });
    await tx.insert(appointments).values(
      sessionDates(first, repeat, count).map((date) => nextOpenDay(date, clinic)).map((startsAt, i) => ({
        patientId,
        procedureId: plan.id,
        sessionNo: i + 1,
        bookedName: patient.name ?? "Unknown",
        treatment: name,
        doctor,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 30 * 60_000),
      })),
    );
  });
  await refreshStage(patientId, { reopen: true });
  await reanalyse(patientId);
  refresh();
  return { success: `${name} added with ${count} ${count === 1 ? "session" : "sessions"}` };
}

export async function saveProcedure(procedureId: number, _: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const name = text(data, "procedure");
  if (!name) return { error: "Enter the procedure" };
  const price = text(data, "price") ? rupees(data, "price") : null;
  if (price === undefined) return { error: "Enter a valid price" };
  const status = procedures.status.enumValues.find((value) => value === data.get("status"));
  if (!status) return { error: "Choose a status" };
  const [plan] = await db()
    .update(procedures)
    .set({ name, price, status, doctor: text(data, "doctor") || null, notes: text(data, "procedureNotes") || null })
    .where(eq(procedures.id, procedureId))
    .returning({ patientId: procedures.patientId });
  if (!plan) return { error: "This procedure no longer exists" };
  if (status === "stopped") {
    await db()
      .update(appointments)
      .set({ status: "cancelled" })
      .where(and(eq(appointments.procedureId, procedureId), eq(appointments.status, "scheduled"), gte(appointments.startsAt, new Date())));
    await refreshStage(plan.patientId);
  }
  await reanalyse(plan.patientId);
  refresh();
  return { success: "Procedure saved" };
}

export async function addPayment(patientId: number, appointmentId: number | null, _: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const amount = rupees(data, "amount");
  if (!amount) return { error: "Enter a valid amount" };
  const method = payments.method.enumValues.find((value) => value === data.get("method"));
  if (!method) return { error: "Choose how it was paid" };
  const paidAt = parseClinicDateTime(text(data, "paidAt"));
  if (!paidAt || paidAt.getTime() > Date.now() + 60_000) return { error: "Choose when it was paid, not in the future" };
  const procedureId = data.get("procedureId") ? id(data, "procedureId") : null;
  if (procedureId) {
    const [plan] = await db().select({ id: procedures.id }).from(procedures).where(and(eq(procedures.id, procedureId), eq(procedures.patientId, patientId)));
    if (!plan) return { error: "Choose a procedure of this client" };
  }
  await db().insert(payments).values({ patientId, appointmentId, procedureId, amount, method, paidAt, note: text(data, "paymentNote") || null, receivedBy: user.id });
  refresh();
  return { success: "Payment saved" };
}

/** Only admins, so that money cannot quietly disappear from the records. */
export async function deletePayment(data: FormData) {
  await requireAdmin();
  await db().delete(payments).where(eq(payments.id, id(data)));
  refresh();
}

function prescriptionFields(data: FormData) {
  const column = (key: string) => data.getAll(`medicine-${key}`).slice(0, 40).map((value) => String(value).trim().slice(0, 300));
  const [names, doses, frequencies, durations, instructions] = ["name", "dose", "frequency", "duration", "instructions"].map(column);
  const starts = column("start");
  const rows = names.map((name, i) => ({ name, dose: doses[i] ?? "", frequency: frequencies[i] ?? "", start: isDay(starts[i]) ? starts[i] : "", duration: durations[i] ?? "", instructions: instructions[i] ?? "" }));
  const medicines = // The start date is filled in by itself, so it does not count.
    rows.filter((row) => Object.entries(row).some(([key, value]) => key !== "start" && value));
  const unnamed = medicines.findIndex((row) => !row.name);
  if (unnamed >= 0) return { error: "Enter the name of every medicine" };
  const doctor = text(data, "doctor").slice(0, 100);
  if (!doctor) return { error: "Enter the doctor" };
  const advice = text(data, "advice") || null;
  const reasons = data.getAll("visit-for").map((value) => String(value).trim().slice(0, 200));
  const comingVisits = data
    .getAll("visit-date")
    .slice(0, 40)
    .map((value, i) => ({ at: String(value).trim(), treatment: reasons[i] || null }))
    .filter((visit) => visit.at || visit.treatment);
  if (comingVisits.some((visit) => !isDay(visit.at))) return { error: "Choose a date for every next visit" };
  comingVisits.sort((a, b) => a.at.localeCompare(b.at));
  const nextVisit = comingVisits[0]?.at ?? null;
  const firstVisit = text(data, "firstVisit") || null;
  if (firstVisit && !isDay(firstVisit)) return { error: "Choose a valid date" };
  const diagnosis = text(data, "diagnosis") || null;
  if (!medicines.length && !advice && !diagnosis && !nextVisit) return { error: "Add a medicine, some advice or a next visit" };
  return { values: { doctor, medicines, advice, firstVisit, nextVisit, comingVisits, diagnosis, procedure: text(data, "procedure").slice(0, 200) || null } };
}

export async function addPrescription(patientId: number, _: FormState, data: FormData): Promise<FormState> {
  const user = await requirePrescriber();
  const { values, error } = prescriptionFields(data);
  if (!values) return { error };
  const [booked] = await db()
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.patientId, patientId), inArray(appointments.status, ["scheduled", "arrived", "visited"])))
    .limit(1);
  if (!booked) return { error: "Prescriptions can be added once an appointment is booked" };
  await db().insert(prescriptions).values({ ...values, patientId, createdBy: user.id });
  refresh();
  return { success: "Prescription added" };
}

export async function savePrescription(prescriptionId: number, _: FormState, data: FormData): Promise<FormState> {
  await requirePrescriber();
  const { values, error } = prescriptionFields(data);
  if (!values) return { error };
  const [saved] = await db().update(prescriptions).set(values).where(eq(prescriptions.id, prescriptionId)).returning({ id: prescriptions.id });
  if (!saved) return { error: "This prescription no longer exists" };
  refresh();
  return { success: "Prescription saved" };
}

export async function deletePrescription(data: FormData) {
  await requireAdmin();
  await db().delete(prescriptions).where(eq(prescriptions.id, id(data)));
  refresh();
}

/** A doctor asks for one client's chat. */
export async function requestChat(patientId: number, _: FormState, data: FormData): Promise<FormState> {
  const user = await requirePrescriber();
  await db()
    .insert(chatRequests)
    .values({ patientId, requestedBy: user.id, reason: text(data, "reason").slice(0, 300) || null })
    .onConflictDoNothing();
  refresh();
  return { success: "Request sent" };
}

/** Staff or an admin share a chat, decline, or stop sharing it. */
export async function answerChatRequest(data: FormData): Promise<FormState> {
  const user = await requireChats();
  const status = (["shared", "declined", "ended"] as const).find((value) => value === data.get("status"));
  if (!status) return { error: "Choose an answer" };
  const [answered] = await db()
    .update(chatRequests)
    .set({ status, answeredBy: user.id, answeredAt: new Date() })
    // Someone else may have answered in the meantime.
    .where(and(eq(chatRequests.id, id(data)), eq(chatRequests.status, status === "ended" ? "shared" : "pending")))
    .returning({ id: chatRequests.id });
  refresh();
  if (!answered) return { error: "Someone else has already answered this" };
  return { success: { shared: "Chat shared", declined: "Request declined", ended: "Chat no longer shared" }[status] };
}

const MIN_PASSWORD = 8;
const roleOf = (data: FormData) => users.role.enumValues.find((value) => value === data.get("role")) ?? "staff";

export async function createUser(_: FormState, data: FormData): Promise<FormState> {
  await requireAdmin();
  const name = text(data, "name");
  const email = text(data, "email").toLowerCase();
  const password = String(data.get("password") ?? "");
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter a name and a valid email" };
  if (password.length < MIN_PASSWORD) return { error: "Password must be at least 8 characters" };
  const [created] = await db()
    .insert(users)
    .values({
      name,
      email,
      passwordHash: await hashPassword(password),
      role: roleOf(data),
      readFrom: sql`(select coalesce(max(id), 0) from messages)`,
    })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  if (!created) return { error: "This email already has an account" };
  refresh();
  return { success: `${name} can now sign in` };
}

export async function setUserRole(data: FormData) {
  const admin = await requireAdmin();
  const userId = id(data);
  // Admins cannot demote themselves, so one admin always remains.
  if (userId === admin.id) return;
  await db().update(users).set({ role: roleOf(data) }).where(eq(users.id, userId));
  refresh();
}

export async function setUserActive(data: FormData) {
  const admin = await requireAdmin();
  const userId = id(data);
  // Admins cannot lock themselves out, so one active admin always remains.
  if (userId === admin.id) return;
  const active = data.get("active") === "true";
  await db().update(users).set({ active }).where(eq(users.id, userId));
  if (!active) await db().delete(sessions).where(eq(sessions.userId, userId));
  refresh();
}

export async function resetPassword(userId: number, _: FormState, data: FormData): Promise<FormState> {
  await requireAdmin();
  const password = String(data.get("password") ?? "");
  if (password.length < MIN_PASSWORD) return { error: "Password must be at least 8 characters" };
  await db()
    .update(users)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(users.id, userId));
  await db().delete(sessions).where(eq(sessions.userId, userId));
  return { success: "Password changed" };
}

async function changeClinic(changes: Partial<Clinic>) {
  await db()
    .insert(settings)
    .values({ id: 1, clinic: changes })
    .onConflictDoUpdate({ target: settings.id, set: { clinic: sql`${settings.clinic} || excluded.clinic` } });
  refresh();
}

export async function saveClinic(_: FormState, data: FormData): Promise<FormState> {
  await requireAdmin();
  const name = text(data, "clinicName").slice(0, 100);
  const address = text(data, "address").slice(0, 200);
  const mapUrl = text(data, "mapUrl");
  if (!name || !address) return { error: "Enter the clinic's name and address" };
  if (mapUrl && !/^https:\/\/\S+$/.test(mapUrl)) return { error: "The map link must start with https://" };
  await changeClinic({ name, address, mapUrl, phone: text(data, "clinicPhone").slice(0, 40) });
  return { success: "Clinic details saved" };
}

export async function saveDoctors(_: FormState, data: FormData): Promise<FormState> {
  await requireAdmin();
  const names = text(data, "doctors").split("\n").map((name) => name.trim().slice(0, 80)).filter(Boolean);
  await changeClinic({ doctors: [...new Set(names)].slice(0, 50) });
  return { success: "Doctors saved" };
}

export async function saveHours(_: FormState, data: FormData): Promise<FormState> {
  await requireAdmin();
  const open = data.getAll("open").map(Number);
  const closedDays = [0, 1, 2, 3, 4, 5, 6].filter((day) => !open.includes(day));
  if (closedDays.length === 7) return { error: "Choose at least one open day" };
  const opensAt = text(data, "opensAt");
  const closesAt = text(data, "closesAt");
  const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!isTime(opensAt) || !isTime(closesAt) || opensAt >= closesAt) return { error: "The closing time must be after the opening time" };
  await changeClinic({ closedDays, opensAt, closesAt });
  return { success: "Hours saved" };
}

const passwordMatches = async (userId: number, password: string) => {
  const [row] = await db().select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId));
  return Boolean(row) && verifyPassword(password, row.hash);
};

/** Everyone can change their own name; admins also the email they sign in with. */
export async function saveProfile(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = text(data, "accountName").slice(0, 100);
  if (!name) return { error: "Enter your name" };
  const email = user.role === "admin" ? text(data, "accountEmail").toLowerCase() : user.email;
  if (email !== user.email) {
    if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter a valid email" };
    if (!(await passwordMatches(user.id, String(data.get("emailPassword") ?? "")))) return { error: "Enter your current password to change the email" };
  }
  try {
    await db().update(users).set({ name, email }).where(eq(users.id, user.id));
  } catch (err) {
    if (isDuplicate(err)) return { error: "This email already has an account" };
    throw err;
  }
  refresh();
  return { success: "Details saved" };
}

export async function changePassword(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const password = String(data.get("newPassword") ?? "");
  if (password.length < MIN_PASSWORD) return { error: "Password must be at least 8 characters" };
  if (password !== String(data.get("repeatPassword") ?? "")) return { error: "The two new passwords are not the same" };
  if (!(await passwordMatches(user.id, String(data.get("currentPassword") ?? "")))) return { error: "The current password is wrong" };
  await db().update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, user.id));
  await signOutOthers(user.id);
  return { success: "Password changed" };
}

export async function markRead(patientId: number, messageId: number) {
  const user = await requireChats();
  if (![patientId, messageId].every((value) => Number.isInteger(value) && value > 0 && value <= 2_147_483_647)) return;
  // Only a message that really is in this chat counts.
  await db().execute(sql`
    insert into chat_reads (user_id, patient_id, message_id)
    select ${user.id}, patient_id, id from messages where id = ${messageId} and patient_id = ${patientId}
    on conflict (user_id, patient_id) do update set message_id = greatest(chat_reads.message_id, excluded.message_id)`);
  refresh();
}
