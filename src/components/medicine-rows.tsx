"use client";

import { Pill, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Medicine } from "@/db/schema";

const fields = [
  { key: "name", label: "Medicine", placeholder: "Name and strength", list: "medicines", wide: true },
  { key: "dose", label: "Dose", placeholder: "1 tablet" },
  { key: "frequency", label: "How often", placeholder: "Twice a day", list: "frequencies" },
  { key: "start", label: "Start from", type: "date" },
  { key: "duration", label: "How long", placeholder: "7 days" },
  { key: "instructions", label: "Instructions", placeholder: "After food", wide: true },
] as const;

/** Medicines are optional: a card appears for each one added. All cards send the same field names, in order. */
export function MedicineRows({ medicines = [], today }: { medicines?: Medicine[]; today: string }) {
  const [rows, setRows] = useState(() => medicines.map((medicine, key) => ({ key, medicine })));
  const next = useRef(rows.length);
  const add = () => setRows([...rows, { key: next.current++, medicine: { name: "", dose: "", frequency: "", start: today, duration: "", instructions: "" } }]);
  return (
    <div className="space-y-3 rounded-2xl border border-brand-500/30 bg-brand-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold"><Pill size={17} aria-hidden className="text-brand-600" /> Medicines</p>
        <button type="button" className="btn-primary" onClick={add}><Plus size={16} /> {rows.length ? "Add another medicine" : "Add medicine"}</button>
      </div>
      {!rows.length && <p className="text-sm text-muted">No medicines on this prescription.</p>}
      {rows.map(({ key, medicine }, i) => (
        <fieldset key={key} className="overflow-hidden rounded-2xl border border-brand-500/40 bg-white">
          <div className="tone-solid tone-orange flex min-h-10 items-center justify-between pr-1.5 pl-3">
            <span className="text-sm font-semibold">Medicine {i + 1}</span>
            <button type="button" aria-label={`Remove medicine ${i + 1}`} title="Remove" onClick={() => setRows(rows.filter((row) => row.key !== key))} className="grid size-8 place-items-center rounded-full hover:bg-white/25">
              <Trash2 size={16} />
            </button>
          </div>
          <div className="grid gap-3 p-3 sm:grid-cols-2">
            {fields.map((field) => (
              <label key={field.key} className={"wide" in field ? "sm:col-span-2" : ""}>
                <span className="mb-1 block text-xs font-semibold text-brand-700">{field.label}</span>
                <input
                  className="input"
                  dir="auto"
                  type={"type" in field ? field.type : "text"}
                  name={`medicine-${field.key}`}
                  list={"list" in field ? field.list : undefined}
                  placeholder={"placeholder" in field ? field.placeholder : undefined}
                  defaultValue={medicine[field.key] ?? ""}
                />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
