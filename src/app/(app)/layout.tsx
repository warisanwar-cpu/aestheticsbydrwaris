import { count, eq } from "drizzle-orm";
import { AutoRefresh } from "@/components/auto-refresh";
import { Shell } from "@/components/shell";
import { db } from "@/db";
import { patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [waiting] = await db().select({ n: count() }).from(patients).where(eq(patients.needsFollowUp, true));
  return (
    <Shell user={{ name: user.name, isAdmin: user.role === "admin" }} waiting={waiting.n}>
      <AutoRefresh />
      {children}
    </Shell>
  );
}
