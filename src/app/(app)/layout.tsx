import { count, eq } from "drizzle-orm";
import { Shell } from "@/components/shell";
import { db } from "@/db";
import { patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { countPendingRequests } from "@/lib/chat-access";
import { getClinic } from "@/lib/settings";
import { countUnread } from "@/lib/unread";
import { dataVersion } from "@/lib/version";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const version = await dataVersion();
  const clinic = await getClinic();
  const [waiting] = await db().select({ n: count() }).from(patients).where(eq(patients.needsFollowUp, true));
  return (
    <Shell clinic={{ name: clinic.name, address: clinic.address, mapUrl: clinic.mapUrl }} user={{ name: user.name, role: user.role }} waiting={waiting.n} unread={await countUnread(user.id)} version={version} requests={await countPendingRequests()}>
      {children}
    </Shell>
  );
}
