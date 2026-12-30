import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { prescribes, readsChats, seesReports } from "./roles";

const COOKIE = "crm_session";
const SESSION_DAYS = 7;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db().delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db().insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db().delete(sessions).where(eq(sessions.id, hashToken(token)));
  jar.delete(COOKIE);
}

/** After a password change: every device except this one has to sign in again. */
export async function signOutOthers(userId: number) {
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  await db().delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, hashToken(token))));
}

export const getUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [user] = await db()
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.id, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
        eq(users.active, true),
      ),
    );
  return user ?? null;
});

/** Call in every page and server action that touches patient data. */
export async function requireUser() {
  return (await getUser()) ?? redirect("/login");
}

export async function requireReports() {
  const user = await requireUser();
  if (!seesReports(user.role)) redirect("/");
  return user;
}

export async function requireChats() {
  const user = await requireUser();
  if (!readsChats(user.role)) redirect("/");
  return user;
}

export async function requirePrescriber() {
  const user = await requireUser();
  if (!prescribes(user.role)) redirect("/");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");
  return user;
}
