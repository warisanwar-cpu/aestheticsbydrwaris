export const ROLES = {
  admin: { label: "Admin", access: "Everything, including reports, income, payments, users and settings" },
  doctor: { label: "Doctor", access: "Clients, appointments, prescriptions and reports. WhatsApp chats only when staff or an admin shares them" },
  staff: { label: "Staff", access: "Clients, chats, appointments and confirmation calls. Reads prescriptions. No reports" },
} as const;

export type Role = keyof typeof ROLES;

/** Staff can read and print prescriptions, but not write them. */
export const prescribes = (role: Role) => role !== "staff";
/** Doctors ask for a chat instead; see `canReadChat`. */
export const readsChats = (role: Role) => role !== "doctor";
export const seesReports = (role: Role) => role !== "staff";
