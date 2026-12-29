import type { Patient } from "@/db/schema";
import { formatPhone } from "@/lib/phone";

export function PatientFields({ patient }: { patient?: Patient }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="name">Full name</label>
        <input className="input" id="name" name="name" defaultValue={patient?.name ?? ""} placeholder={patient ? "Not known yet" : undefined} required={!patient} />
      </div>
      <div>
        <label className="label" htmlFor="phone">Phone</label>
        <input className="input" id="phone" name="phone" type="tel" placeholder="03001234567" defaultValue={patient?.phone ? formatPhone(patient.phone) : ""} required />
      </div>
      <div>
        <label className="label" htmlFor="treatment">Treatment</label>
        <input className="input" id="treatment" name="treatment" defaultValue={patient?.treatment ?? ""} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label" htmlFor="gender">Gender</label>
          <select className="input" id="gender" name="gender" defaultValue={patient?.gender ?? ""}>
            <option value="">Not set</option>
            <option>Female</option>
            <option>Male</option>
            <option>Other</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="age">Age</label>
          <input className="input" id="age" name="age" type="number" min={0} max={120} defaultValue={patient?.age ?? ""} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="concern">Main concern</label>
        <input className="input" id="concern" name="concern" defaultValue={patient?.concern ?? ""} />
      </div>
      <div>
        <label className="label" htmlFor="city">City</label>
        <input className="input" id="city" name="city" defaultValue={patient?.city ?? ""} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="medicalHistory">Medical history</label>
        <textarea className="input" id="medicalHistory" name="medicalHistory" rows={2} placeholder="Allergies, conditions, medicines" defaultValue={patient?.medicalHistory ?? ""} />
      </div>
    </div>
  );
}
