import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PatientFields } from "@/components/patient-fields";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { createPatient } from "../../actions";

export const metadata: Metadata = { title: "Add patient" };

export default async function NewPatientPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Add patient" />
      <div className="card max-w-2xl p-4">
        <ActionForm action={createPatient} submit="Save patient">
          <PatientFields />
        </ActionForm>
      </div>
    </>
  );
}
