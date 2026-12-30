import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import type { Clinic } from "../lib/clinic";

const time = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "doctor", "staff"] }).notNull().default("staff"),
  active: boolean("active").notNull().default(true),
  // Messages up to this id were there before the user, so they are not shown as new.
  readFrom: integer("read_from").notNull().default(0),
  createdAt: time("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  // SHA-256 of the cookie token, so a database leak does not leak logins.
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: time("expires_at").notNull(),
});

export const patients = pgTable(
  "patients",
  {
    id: serial("id").primaryKey(),
    name: text("name"),
    // Digits only, with country code: 923001234567 (same as WhatsApp's wa_id).
    phone: text("phone").unique(),
    stage: text("stage", { enum: ["lead", "booked", "arrived", "visited", "no_show", "closed"] })
      .notNull()
      .default("lead"),
    source: text("source", { enum: ["whatsapp", "calendar", "walk_in", "manual"] })
      .notNull()
      .default("manual"),
    treatment: text("treatment"),
    gender: text("gender"),
    age: integer("age"),
    city: text("city"),
    concern: text("concern"),
    // Allergies, conditions and medicines.
    medicalHistory: text("medical_history"),
    needsFollowUp: boolean("needs_follow_up").notNull().default(false),
    lastMessageAt: time("last_message_at"),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [index("patients_created_idx").on(t.createdAt)],
);

/** A treatment that a patient takes after a visit, often over several sessions. */
export const procedures = pgTable(
  "procedures",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    doctor: text("doctor"),
    // Agreed total in PKR. Null: not agreed yet.
    price: integer("price"),
    status: text("status", { enum: ["active", "completed", "stopped"] }).notNull().default("active"),
    notes: text("notes"),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [index("procedures_patient_idx").on(t.patientId)],
);

export const appointments = pgTable(
  "appointments",
  {
    id: serial("id").primaryKey(),
    // Null when a calendar event has no readable phone number.
    patientId: integer("patient_id").references(() => patients.id, {
      onDelete: "cascade",
    }),
    // Set when this is a session of a procedure.
    procedureId: integer("procedure_id").references(() => procedures.id, { onDelete: "set null" }),
    sessionNo: integer("session_no"),
    googleEventId: text("google_event_id").unique(),
    // Name given for this booking; may differ from the patient's own name.
    bookedName: text("booked_name").notNull(),
    treatment: text("treatment"),
    startsAt: time("starts_at").notNull(),
    endsAt: time("ends_at").notNull(),
    status: text("status", {
      enum: ["scheduled", "arrived", "visited", "no_show", "cancelled"],
    })
      .notNull()
      .default("scheduled"),
    // Staff call every booking to confirm it. Null: not called yet.
    callResult: text("call_result", { enum: ["confirmed", "no_answer"] }),
    calledAt: time("called_at"),
    calledBy: integer("called_by").references(() => users.id, { onDelete: "set null" }),
    // When staff marked the patient as arrived on the day itself, and who last changed the status.
    arrivedAt: time("arrived_at"),
    markedBy: integer("marked_by").references(() => users.id, { onDelete: "set null" }),
    // Came without a booking.
    walkIn: boolean("walk_in").notNull().default(false),
    // From the booking; calendar changes overwrite it.
    notes: text("notes"),
    // Filled in by staff, never touched by the calendar sync.
    doctor: text("doctor"),
    treatmentDone: text("treatment_done"),
    // No longer used: amounts were copied to `payments`.
    amount: integer("amount"),
    visitNotes: text("visit_notes"),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("appointments_starts_idx").on(t.startsAt),
    index("appointments_patient_idx").on(t.patientId),
    index("appointments_procedure_idx").on(t.procedureId),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    procedureId: integer("procedure_id").references(() => procedures.id, { onDelete: "set null" }),
    appointmentId: integer("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
    // In PKR.
    amount: integer("amount").notNull(),
    method: text("method", { enum: ["cash", "card", "bank", "wallet", "other"] }).notNull(),
    note: text("note"),
    paidAt: time("paid_at").notNull(),
    receivedBy: integer("received_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [index("payments_patient_idx").on(t.patientId), index("payments_paid_idx").on(t.paidAt)],
);

/** `start` is a day like 2026-12-30; prescriptions from before it existed have none. */
export type Medicine = { name: string; dose: string; frequency: string; start?: string; duration: string; instructions: string };
/** `at` is a day; the first prescriptions saved a full time instead. See `visitsOf`. */
export type ComingVisit = { at: string; treatment: string | null };

export const prescriptions = pgTable(
  "prescriptions",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    doctor: text("doctor").notNull(),
    // Starts as the treatment of the appointment; the doctor can change it.
    procedure: text("procedure"),
    diagnosis: text("diagnosis"),
    medicines: jsonb("medicines").$type<Medicine[]>().notNull(),
    advice: text("advice"),
    // Both are printed on the prescription; changing them does not change an appointment.
    firstVisit: date("first_visit"),
    nextVisit: date("next_visit"),
    // All next visits, earliest first; the first one is also `nextVisit`.
    comingVisits: jsonb("coming_visits").$type<ComingVisit[]>().notNull().default([]),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [index("prescriptions_patient_idx").on(t.patientId)],
);

export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    direction: text("direction", { enum: ["in", "out"] }).notNull(),
    type: text("type").notNull().default("text"),
    body: text("body").notNull(),
    // WhatsApp message id, used to ignore retries.
    externalId: text("external_id").unique(),
    // Photo in Google Drive.
    driveFileId: text("drive_file_id").unique(),
    sentAt: time("sent_at").notNull(),
  },
  (t) => [index("messages_patient_idx").on(t.patientId, t.sentAt)],
);

/** The last message each user has seen in each chat. */
export const chatReads = pgTable(
  "chat_reads",
  {
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
    messageId: integer("message_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.patientId] })],
);

/** A doctor asks staff or an admin to share one client's WhatsApp chat. */
export const chatRequests = pgTable(
  "chat_requests",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    requestedBy: integer("requested_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: text("reason"),
    status: text("status", { enum: ["pending", "shared", "declined", "ended"] }).notNull().default("pending"),
    answeredBy: integer("answered_by").references(() => users.id, { onDelete: "set null" }),
    answeredAt: time("answered_at"),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  // One open request per doctor and client, also after a double click.
  (t) => [uniqueIndex("chat_requests_open_idx").on(t.patientId, t.requestedBy).where(sql`${t.status} in ('pending', 'shared')`)],
);

export const notes = pgTable(
  "notes",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    authorId: integer("author_id").references(() => users.id, {
      onDelete: "set null",
    }),
    body: text("body").notNull(),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [index("notes_patient_idx").on(t.patientId)],
);

export type PatientDetails = {
  gender?: string;
  ageRange?: string;
  city?: string;
  concern?: string;
  duration?: string;
  previousTreatment?: string;
};

/** What Gemini found in a patient's chat and bookings. */
export const insights = pgTable("insights", {
  patientId: integer("patient_id")
    .primaryKey()
    .references(() => patients.id, { onDelete: "cascade" }),
  // Null when Gemini gave no usable answer.
  summary: text("summary"),
  interest: text("interest", { enum: ["hot", "warm", "cold"] }),
  treatments: text("treatments").array().notNull(),
  topics: text("topics").array().notNull(),
  // The patient's last message time when this was written.
  analysedUntil: time("analysed_until").notNull(),
  details: jsonb("details").$type<PatientDetails>().notNull().default({}),
  // A booking changed since, so read everything again.
  stale: boolean("stale").notNull().default(true),
});

type SourceStatus = { at?: string; error?: string };
export type SyncStatus = { sheet?: SourceStatus; calendar?: SourceStatus; drive?: SourceStatus };

/** The connected Google account (always id 1) and how far each source was read. */
export const googleAccount = pgTable("google_account", {
  id: integer("id").primaryKey(),
  refreshToken: text("refresh_token").notNull(),
  sheetRow: integer("sheet_row").notNull().default(1),
  calendarToken: text("calendar_token"),
  driveSince: time("drive_since"),
  status: jsonb("status").$type<SyncStatus>().notNull().default({}),
});

/** What admins change on the Settings page (always id 1). Missing values use the defaults. */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey(),
  clinic: jsonb("clinic").$type<Partial<Clinic>>().notNull().default({}),
});

export type Patient = typeof patients.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type Procedure = typeof procedures.$inferSelect;
export type Prescription = typeof prescriptions.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Stage = Patient["stage"];
export type AppointmentStatus = Appointment["status"];
