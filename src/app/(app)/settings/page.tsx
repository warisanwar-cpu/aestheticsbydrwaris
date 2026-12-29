import { CalendarDays, Clock, ImageIcon, MapPin, MessagesSquare, RefreshCw, Stethoscope } from "lucide-react";
import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PageHeader, Section } from "@/components/ui";
import { db } from "@/db";
import { googleAccount } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { WEEKDAYS } from "@/lib/clinic";
import { getClinic } from "@/lib/settings";
import { formatDateTime } from "@/lib/time";
import { saveClinic, saveDoctors, saveHours } from "../actions";

export const metadata: Metadata = { title: "Settings" };

const sources = [
  { key: "sheet", label: "WhatsApp chats", icon: MessagesSquare },
  { key: "calendar", label: "Bookings", icon: CalendarDays },
  { key: "drive", label: "Client photos", icon: ImageIcon },
] as const;

export default async function SettingsPage() {
  await requireAdmin();
  const [clinic, [account]] = await Promise.all([
    getClinic(),
    db().select({ status: googleAccount.status }).from(googleAccount),
  ]);
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Section title="Clinic details" icon={MapPin}>
            <div className="p-4">
              <ActionForm action={saveClinic} submit="Save clinic" keep>
                <div>
                  <label className="label" htmlFor="clinicName">Clinic name</label>
                  <input className="input" id="clinicName" name="clinicName" defaultValue={clinic.name} required />
                </div>
                <div>
                  <label className="label" htmlFor="clinicPhone">Phone</label>
                  <input className="input" id="clinicPhone" name="clinicPhone" type="tel" defaultValue={clinic.phone} />
                </div>
                <div>
                  <label className="label" htmlFor="address">Address</label>
                  <input className="input" id="address" name="address" defaultValue={clinic.address} required />
                </div>
                <div>
                  <label className="label" htmlFor="mapUrl">Google Maps link</label>
                  <input className="input" id="mapUrl" name="mapUrl" type="url" defaultValue={clinic.mapUrl} />
                </div>
                <p className="text-sm text-muted">Shown at the top of the CRM and on printed records.</p>
              </ActionForm>
            </div>
          </Section>
          <Section title="Doctors" icon={Stethoscope} tone="violet">
            <div className="p-4">
              <ActionForm action={saveDoctors} submit="Save doctors" keep>
                <div>
                  <label className="label" htmlFor="doctors">One name on each line</label>
                  <textarea className="input" id="doctors" name="doctors" rows={4} defaultValue={clinic.doctors.join("\n")} />
                </div>
                <p className="text-sm text-muted">Suggested when staff fill in a visit or a procedure.</p>
              </ActionForm>
            </div>
          </Section>
        </div>

        <div className="space-y-5">
          <Section title="Opening hours" icon={Clock} tone="blue">
            <div className="p-4">
              <ActionForm action={saveHours} submit="Save hours" keep>
                <fieldset>
                  <legend className="label">Open on</legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                      <label key={day} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-2xl border border-ink/15 px-3 text-sm font-medium transition hover:border-brand-500 has-checked:border-brand-500 has-checked:bg-brand-50">
                        <input type="checkbox" name="open" value={day} defaultChecked={!clinic.closedDays.includes(day)} className="size-4" />
                        {WEEKDAYS[day]}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label" htmlFor="opensAt">Opens</label>
                    <input className="input" id="opensAt" name="opensAt" type="time" defaultValue={clinic.opensAt} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="closesAt">Closes</label>
                    <input className="input" id="closesAt" name="closesAt" type="time" defaultValue={clinic.closesAt} required />
                  </div>
                </div>
                <p className="text-sm text-muted">
                  Staff cannot add appointments outside these hours, and sessions on a closed day move to the next open day. The WhatsApp assistant has its own hours and does not change with these.
                </p>
              </ActionForm>
            </div>
          </Section>
          <Section title="Automatic updates" icon={RefreshCw} tone="gold">
            <ul className="divide-y divide-line">
              {sources.map(({ key, label, icon: Icon }) => {
                const source = account?.status[key];
                return (
                  <li key={key} className="flex items-center gap-3 px-4 py-3 text-sm">
                    <Icon size={18} aria-hidden className="shrink-0 text-muted" />
                    <span className="flex-1 font-medium">{label}</span>
                    <span className="text-right text-muted">{source?.at ? `Updated ${formatDateTime(new Date(source.at))}` : "Not updated yet"}</span>
                    <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${source?.at && !source.error ? "bg-leaf" : "bg-red-600"}`} />
                    <span className="sr-only">{source?.at && !source.error ? "Working" : "Not working"}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>
      </div>
    </>
  );
}
