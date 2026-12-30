import { eq } from "drizzle-orm";
import { db } from "@/db";
import { messages } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { canReadChat } from "@/lib/chat-access";
import { googleFetch } from "@/lib/google";

/** Shows a patient's photo from Google Drive to signed-in users who may read that chat. */
export async function GET(_: Request, { params }: RouteContext<"/api/images/[id]">) {
  const user = await getUser();
  if (!user) return new Response("Sign in first", { status: 401 });
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) return new Response("Not found", { status: 404 });
  const [message] = await db().select({ file: messages.driveFileId, patientId: messages.patientId }).from(messages).where(eq(messages.id, Number(id)));
  if (message && !(await canReadChat(user, message.patientId))) return new Response("Not allowed", { status: 403 });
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
