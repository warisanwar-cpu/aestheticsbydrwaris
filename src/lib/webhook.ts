import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Returns an error response, or null when the shared secret matches. */
export function rejectWebhook(request: Request): Response | null {
  const secret = process.env.CRM_WEBHOOK_SECRET;
  if (!secret) {
    return Response.json({ error: "CRM_WEBHOOK_SECRET is not set" }, { status: 503 });
  }
  const given = request.headers.get("x-crm-secret") ?? "";
  return timingSafeEqual(digest(given), digest(secret))
    ? null
    : Response.json({ error: "Unauthorized" }, { status: 401 });
}

export async function readObject(request: Request): Promise<Record<string, unknown> | null> {
  const body: unknown = await request.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

export const asText = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
