export const ROLES = {
  admin: { label: "Admin", access: "Everything, including reports, income, payments, users and settings" },
  doctor: { label: "Doctor", access: "Clients, chats, appointments and reports" },
  staff: { label: "Staff", access: "Clients, chats, appointments and confirmation calls. No reports" },
} as const;

export type Role = keyof typeof ROLES;

export const seesReports = (role: Role) => role !== "staff";
