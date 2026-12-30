import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PatientFields } from "@/components/patient-fields";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { createPatient } from "../../actions";

export const metadata: Metadata = { title: "Add client" };

export default async function NewPatientPage({ searchParams }: PageProps<"/patients/new">) {
  await requireUser();
  const { walkIn } = await searchParams;
  return (
    <>
      <PageHeader title="Add client" />
      <div className="card tone-card tone-orange max-w-2xl p-5">
        <ActionForm action={createPatient} submit="Save client">
          <PatientFields />
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="walkIn" defaultChecked={walkIn === "1"} className="size-4 accent-brand-600" />
            Walk-in: the client is at the clinic now
          </label>
        </ActionForm>
      </div>
    </>
  );
}
