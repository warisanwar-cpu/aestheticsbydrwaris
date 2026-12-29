import { cookies } from "next/headers";
import { db } from "@/db";
import { googleAccount } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { appUrl, encrypt, redirectUri, requestToken, SCOPES } from "@/lib/google";
import { syncGoogle } from "@/lib/google-sync";

export async function GET(request: Request) {
  await requireAdmin();
  const back = (result: string) => Response.redirect(`${appUrl(request)}/import?google=${result}`);
  const params = new URL(request.url).searchParams;
  const jar = await cookies();
  const state = jar.get("crm_google_state")?.value;
  jar.delete({ name: "crm_google_state", path: "/api/google" });
  const code = params.get("code");
  if (!state || state !== params.get("state") || !code) return back("cancelled");

  try {
    const token = await requestToken({ grant_type: "authorization_code", code, redirect_uri: redirectUri(request) });
    const granted = token.scope?.split(" ") ?? [];
    // Google lets people untick single permissions.
    if (!token.refresh_token || !SCOPES.every((scope) => granted.includes(scope))) return back("permissions");
    const refreshToken = encrypt(token.refresh_token);
    await db()
      .insert(googleAccount)
      .values({ id: 1, refreshToken })
      .onConflictDoUpdate({ target: googleAccount.id, set: { refreshToken, status: {} } });
  } catch (err) {
    console.error("Google connect failed:", err);
    return back("failed");
  }
  void syncGoogle().catch((err) => console.error("Google sync failed:", err));
  return back("connected");
}
