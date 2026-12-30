"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Medicine } from "@/db/schema";

const EMPTY: Medicine = { name: "", dose: "", frequency: "", duration: "", instructions: "" };
const fields = [
  { key: "name", label: "Medicine", placeholder: "Name and strength", list: "medicines", wide: true },
  { key: "dose", label: "Dose", placeholder: "1 tablet" },
  { key: "frequency", label: "How often", placeholder: "Twice a day", list: "frequencies" },
  { key: "duration", label: "How long", placeholder: "7 days" },
  { key: "instructions", label: "Instructions", placeholder: "After food" },
] as const;

/** One card per medicine, with buttons to add and remove. All rows send the same field names, in order. */
export function MedicineRows({ medicines }: { medicines?: Medicine[] }) {
  const [rows, setRows] = useState(() => (medicines?.length ? medicines : [EMPTY]).map((medicine, key) => ({ key, medicine })));
  const next = useRef(rows.length);
  return (
    <div className="space-y-3">
      {rows.map(({ key, medicine }, i) => (
        <fieldset key={key} className="rounded-2xl border border-line bg-canvas p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold">Medicine {i + 1}</span>
            {rows.length > 1 && (
              <button type="button" aria-label={`Remove medicine ${i + 1}`} title="Remove" onClick={() => setRows(rows.filter((row) => row.key !== key))} className="grid size-8 place-items-center rounded-full text-muted hover:bg-red-50 hover:text-red-700">
                <Trash2 size={16} />
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((field) => (
              <label key={field.key} className={"wide" in field ? "sm:col-span-2" : ""}>
                <span className="mb-1 block text-xs font-medium text-muted">{field.label}</span>
                <input className="input" dir="auto" name={`medicine-${field.key}`} list={"list" in field ? field.list : undefined} placeholder={field.placeholder} defaultValue={medicine[field.key]} />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <button type="button" className="btn" onClick={() => setRows([...rows, { key: next.current++, medicine: EMPTY }])}><Plus size={16} /> Add another medicine</button>
    </div>
  );
}
