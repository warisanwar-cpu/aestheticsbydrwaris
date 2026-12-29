import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { requireAdmin } from "@/lib/auth";
import { appUrl, googleConfigured, redirectUri, SCOPES } from "@/lib/google";

export async function GET(request: Request) {
  await requireAdmin();
  if (!googleConfigured()) return Response.redirect(`${appUrl(request)}/import`);
  const state = randomBytes(24).toString("base64url");
  (await cookies()).set("crm_google_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/google",
    maxAge: 600,
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(request),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();
  return Response.redirect(url);
}
