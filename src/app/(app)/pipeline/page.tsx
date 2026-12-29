import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Pipeline } from "@/components/pipeline";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Pipeline" };

export default async function PipelinePage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Patient pipeline">
        <Link href="/patients/new?walkIn=1" className="btn-primary"><UserPlus size={16} /> Add walk-in</Link>
      </PageHeader>
      <Pipeline fullPage />
    </>
  );
}
