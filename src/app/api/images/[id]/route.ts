import { eq } from "drizzle-orm";
import { db } from "@/db";
import { messages } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { googleFetch } from "@/lib/google";

/** Shows a patient's photo from Google Drive to signed-in staff only. */
export async function GET(_: Request, { params }: RouteContext<"/api/images/[id]">) {
  if (!(await getUser())) return new Response("Sign in first", { status: 401 });
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) return new Response("Not found", { status: 404 });
  const [message] = await db().select({ file: messages.driveFileId }).from(messages).where(eq(messages.id, Number(id)));
  if (!message?.file) return new Response("Not found", { status: 404 });
  try {
    const image = await googleFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(message.file)}`, { alt: "media" });
    const type = image.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) return new Response("Not an image", { status: 415 });
    return new Response(image.body, {
      headers: {
        "content-type": type,
        "cache-control": "private, max-age=86400",
        "content-security-policy": "default-src 'none'; sandbox",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (err) {
    console.error("Image failed:", err instanceof Error ? err.message : err);
    return new Response("Image not available", { status: 502 });
  }
}
