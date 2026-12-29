import { getUser } from "@/lib/auth";
import { dataVersion } from "@/lib/version";

// Changes when a new version of the CRM is deployed.
const STARTED = Date.now();

/** Open pages ask for this every few seconds to know when to update. */
export async function GET() {
  if (!(await getUser())) return new Response("Sign in first", { status: 401 });
  return Response.json({ version: await dataVersion(), started: STARTED }, { headers: { "cache-control": "no-store" } });
}
