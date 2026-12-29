import { count, eq } from "drizzle-orm";
import { Shell } from "@/components/shell";
import { db } from "@/db";
import { patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { dataVersion } from "@/lib/version";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const version = await dataVersion();
  const [waiting] = await db().select({ n: count() }).from(patients).where(eq(patients.needsFollowUp, true));
  return (
    <Shell user={{ name: user.name, role: user.role }} waiting={waiting.n} version={version}>
      {children}
    </Shell>
  );
}
