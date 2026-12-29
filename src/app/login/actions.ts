"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password.mjs";

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60_000;
// In memory: enough for one server instance.
const failures = new Map<string, { count: number; until: number }>();
const dummyHash = hashPassword("unused");

export async function login(_: FormState, data: FormData): Promise<FormState> {
  const email = String(data.get("email") ?? "").trim().toLowerCase();
  const password = String(data.get("password") ?? "");
  const now = Date.now();
  for (const [key, entry] of failures) if (entry.until < now) failures.delete(key);

  const key = `${(await headers()).get("x-real-ip") ?? ""}|${email}`;
  const entry = failures.get(key) ?? { count: 0, until: now + WINDOW_MS };
  if (entry.count >= MAX_FAILURES) return { error: "Too many attempts. Try again in 15 minutes." };
  // Counted before the slow check so parallel attempts cannot slip through.
  entry.count += 1;
  failures.set(key, entry);

  const [user] = await db().select().from(users).where(eq(users.email, email));
  // Always do the hash work so timing does not reveal which emails exist.
  const matches = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
  if (!user?.active || !matches) return { error: "Wrong email or password" };

  failures.delete(key);
  await createSession(user.id);
  redirect("/");
}
