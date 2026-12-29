import "server-only";
import { cache } from "react";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { CLINIC_DEFAULTS, type Clinic } from "./clinic";

/** The clinic's details as saved on the Settings page. */
export const getClinic = cache(async (): Promise<Clinic> => {
  const [row] = await db().select().from(settings);
  return row ? { ...CLINIC_DEFAULTS, ...row.clinic } : CLINIC_DEFAULTS;
});
