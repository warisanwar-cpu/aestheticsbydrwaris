import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { googleAccount } from "@/db/schema";

export const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
];
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export class GoogleError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export const googleConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** The public address; behind Railway's proxy the request itself shows an internal one. */
export function appUrl(request: Request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  return new URL(request.url).origin;
}
export const redirectUri = (request: Request) => `${appUrl(request)}/api/google/callback`;

// The refresh token is stored encrypted, so a database leak alone does not open the clinic's Google account.
const encryptionKey = () => createHash("sha256").update(`crm:${process.env.GOOGLE_CLIENT_SECRET}`).digest();

export function encrypt(text: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}
function decrypt(value: string) {
  const raw = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

export async function requestToken(params: Record<string, string>) {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      ...params,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new GoogleError(data.error ?? "token request failed", response.status);
  return data as { access_token: string; expires_in: number; refresh_token?: string; scope?: string };
}

let cached: { stored: string; token: string; expires: number } | null = null;

async function accessToken() {
  const [account] = await db().select({ stored: googleAccount.refreshToken }).from(googleAccount).where(eq(googleAccount.id, 1));
  if (!account) throw new GoogleError("Google is not connected", 401);
  if (cached?.stored === account.stored && cached.expires > Date.now()) return cached.token;

  const reconnect = "Google access has ended. Connect Google again.";
  let refreshToken: string;
  try {
    refreshToken = decrypt(account.stored);
  } catch {
    throw new GoogleError(reconnect, 401); // The client secret was changed.
  }
  try {
    const data = await requestToken({ grant_type: "refresh_token", refresh_token: refreshToken });
    cached = { stored: account.stored, token: data.access_token, expires: Date.now() + (data.expires_in - 120) * 1000 };
    return data.access_token;
  } catch (err) {
    if (err instanceof GoogleError && err.message === "invalid_grant") throw new GoogleError(reconnect, 401);
    throw err;
  }
}

export async function googleFetch(url: string, params: Record<string, string> | [string, string][] = {}) {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`, {
    headers: { authorization: `Bearer ${await accessToken()}` },
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new GoogleError(data?.error?.message ?? `Google answered ${response.status}`, response.status);
  }
  return response;
}
