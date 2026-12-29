import { count, eq } from "drizzle-orm";
import Image from "next/image";
import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { Nav } from "@/components/nav";
import { db } from "@/db";
import { patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { logout } from "./actions";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [waiting] = await db().select({ n: count() }).from(patients).where(eq(patients.needsFollowUp, true));
  return (
    <div className="min-h-dvh md:flex">
      <AutoRefresh />
      <aside className="border-b border-stone-200 bg-white p-4 md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:border-r md:border-b-0">
        <Link href="/" className="mb-3 block md:mb-6">
          <Image src="/logo.webp" alt="Dr. Waris Anwar Aesthetics" width={350} height={86} priority unoptimized className="h-auto w-44 md:w-full" />
        </Link>
        <Nav isAdmin={user.role === "admin"} waiting={waiting.n} />
        <div className="mt-3 flex items-center justify-between gap-2 md:mt-auto md:border-t md:border-stone-200 md:pt-4">
          <div className="min-w-0 text-sm">
            <p className="truncate font-medium">{user.name}</p>
            <p className="text-xs text-stone-600">{user.role === "admin" ? "Admin" : "Staff"}</p>
          </div>
          <form action={logout}>
            <button className="btn px-2.5 py-1 text-xs">Sign out</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <div className="mx-auto max-w-[100rem]">{children}</div>
      </main>
    </div>
  );
}
