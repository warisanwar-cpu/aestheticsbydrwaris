"use server";

import { and, asc, eq, gte, inArray, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { db } from "@/db";
import { appointments, notes, patients, sessions, users } from "@/db/schema";
import { destroySession, requireAdmin, requireUser } from "@/lib/auth";
import { hashPassword } from "@/lib/password.mjs";
import { normalizePhone } from "@/lib/phone";
import { refreshStage } from "@/lib/stage";
import { clinicDay, dayRange, parseClinicDateTime } from "@/lib/time";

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
  if (!name) return { error: "Enter the patient's name" };
  const ageText = text(data, "age");
  const age = ageText ? Number(ageText) : null;
  if (age !== null && (!Number.isInteger(age) || age < 0 || age > 120)) {
    return { error: "Enter a valid age" };
  }
  return {
    values: {
      phone,
      name,
      age,
      gender: text(data, "gender") || null,
      treatment: text(data, "treatment") || null,
      city: text(data, "city") || null,
      concern: text(data, "concern") || null,
      medicalHistory: text(data, "medicalHistory") || null,
    },
  };
}

/** Checks in today's booking, or records a walk-in when there is none. */
async function checkIn(patientId: number) {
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
      await tx.update(appointments).set({ status: "arrived" }).where(eq(appointments.id, booked.id));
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
      walkIn: true,
    });
  });
  await refreshStage(patientId, { reopen: true });
}

export async function markArrived(data: FormData) {
  await requireUser();
  await checkIn(id(data));
  refresh();
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function createPatient(_: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const { values, error } = patientFields(data);
  if (!values) return { error };
  const walkIn = data.get("walkIn") === "on";
  const [created] = await db()
    .insert(patients)
    .values({ ...values, source: walkIn ? "walk_in" : "manual" })
    .onConflictDoNothing({ target: patients.phone })
    .returning({ id: patients.id });
  if (!created) {
    return { error: "A patient with this phone number already exists. Search for it on the Patients page." };
  }
  if (walkIn) await checkIn(created.id);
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
    if (isDuplicate(err)) return { error: "Another patient already has this phone number" };
    throw err;
  }
  refresh();
  return { success: "Details saved" };
}

export async function markFollowedUp(data: FormData) {
  await requireUser();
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
  refresh();
  return { success: "Note saved" };
}

export async function addAppointment(patientId: number, _: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const startsAt = parseClinicDateTime(text(data, "startsAt"));
  if (!startsAt) return { error: "Choose a date and time" };
  const [patient] = await db().select().from(patients).where(eq(patients.id, patientId));
  if (!patient) return { error: "Patient not found" };
  const visited = data.get("visited") === "on";
  if (visited && startsAt > new Date()) return { error: "A visit that already happened cannot be in the future" };
  await db().insert(appointments).values({
    patientId,
    status: visited ? "visited" : "scheduled",
    bookedName: patient.name ?? "Unknown",
    treatment: text(data, "treatment") || patient.treatment,
    startsAt,
    endsAt: new Date(startsAt.getTime() + 30 * 60_000),
  });
  await refreshStage(patientId, { reopen: true });
  refresh();
  return { success: visited ? "Visit added" : "Appointment added" };
}

export async function setAppointmentStatus(data: FormData) {
  await requireUser();
  const status = appointments.status.enumValues.find((value) => value === data.get("status"));
  if (!status) throw new Error("Invalid status");
  const [row] = await db()
    .update(appointments)
    .set({ status })
    .where(eq(appointments.id, id(data)))
    .returning({ patientId: appointments.patientId });
  if (row?.patientId) await refreshStage(row.patientId);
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

export async function markMany(data: FormData) {
  await requireUser();
  const status = data.get("status") === "visited" ? "visited" : "no_show";
  const ids = data.getAll("ids").map(Number).filter((value) => Number.isInteger(value) && value > 0);
  if (!ids.length) return;
  const rows = await db()
    .update(appointments)
    .set({ status })
    // Skips anything a colleague marked in the meantime.
    .where(and(inArray(appointments.id, ids), inArray(appointments.status, ["scheduled", "arrived"])))
    .returning({ patientId: appointments.patientId });
  for (const patientId of new Set(rows.map((row) => row.patientId))) if (patientId) await refreshStage(patientId);
  refresh();
}

export async function saveVisit(visitId: number, _: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const status = appointments.status.enumValues.find((value) => value === data.get("status"));
  if (!status) return { error: "Choose a status" };
  const amountText = text(data, "amount");
  const amount = amountText ? Number(amountText) : null;
  if (amount !== null && (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000)) return { error: "Enter a valid amount" };
  const [visit] = await db().select().from(appointments).where(eq(appointments.id, visitId));
  if (!visit) return { error: "This visit no longer exists" };

  // Google Calendar decides the time of its own bookings.
  const startsAt = visit.googleEventId ? visit.startsAt : parseClinicDateTime(text(data, "startsAt"));
  if (!startsAt) return { error: "Choose a date and time" };
  const callResult = appointments.callResult.enumValues.find((value) => value === data.get("callResult")) ?? null;
  await db()
    .update(appointments)
    .set({
      status,
      ...(callResult !== visit.callResult && { callResult, calledAt: callResult && new Date(), calledBy: callResult && user.id }),
      amount,
      startsAt,
      endsAt: new Date(startsAt.getTime() + visit.endsAt.getTime() - visit.startsAt.getTime()),
      doctor: text(data, "doctor") || null,
      treatmentDone: text(data, "treatmentDone") || null,
      visitNotes: text(data, "visitNotes") || null,
    })
    .where(eq(appointments.id, visitId));
  if (visit.patientId) await refreshStage(visit.patientId);
  refresh();
  return { success: "Visit saved" };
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
