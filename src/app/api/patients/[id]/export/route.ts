import { kinds, sourceLabels, statusLabels } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { loadPatientFile } from "@/lib/patient-file";
import { formatPhone } from "@/lib/phone";
import { toClinicInput } from "@/lib/time";

const stamp = (date: Date) => toClinicInput(date).replace("T", " ");

/** One patient's details and full history as CSV. */
export async function GET(request: Request, { params }: RouteContext<"/api/patients/[id]/export">) {
  if (!(await getUser())) return new Response("Sign in first", { status: 401 });
  const { id } = await params;
  const file = /^\d{1,9}$/.test(id) ? await loadPatientFile(Number(id)) : null;
  if (!file) return new Response("Not found", { status: 404 });
  const withNotes = new URL(request.url).searchParams.get("notes") === "1";
  const { patient, care, insight } = file;

  const csv = toCsv([
    ["Dr. Waris Anwar Aesthetics"],
    [`${kinds[file.kind].label} record`, stamp(new Date())],
    [],
    ["Name", patient.name],
    ["Phone", formatPhone(patient.phone)],
    ["Age", patient.age ?? insight?.details.ageRange],
    ["Gender", patient.gender],
    ["City", patient.city],
    ["Source", sourceLabels[patient.source]],
    ["Interested in", insight?.treatments.join(", ") || patient.treatment],
    ["Main concern", patient.concern],
    ["Medical history", patient.medicalHistory],
    ["Total paid (PKR)", care.received],
    ["Balance due (PKR)", care.due],
    [],
    ["Date", "Type", "What", "Details", "Status", "Person", "Amount (PKR)"],
    ...file.history
      .filter((event) => withNotes || event.type !== "Note")
      .map((event) => [stamp(event.at), event.type, event.title, event.detail, event.status, event.person, event.amount]),
    ...file.upcoming.map((visit) => [
      stamp(visit.startsAt), "Coming appointment", `${visit.treatment ?? "Visit"}${visit.sessionNo ? `, session ${visit.sessionNo}` : ""}`, null, statusLabels[visit.status], visit.doctor, null,
    ]),
  ]);
  const name = (patient.name ?? "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "patient";
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}-${patient.id}.csv"`,
      "cache-control": "no-store",
    },
  });
}
