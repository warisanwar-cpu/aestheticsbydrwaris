"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { ComingVisit } from "@/db/schema";

/** The next visits of a prescription: a date and what it is for, as many as needed. */
export function VisitRows({ visits, id }: { visits: ComingVisit[]; id: string }) {
  const [rows, setRows] = useState(() => (visits.length ? visits : [{ at: "", treatment: null }]).map((visit, key) => ({ key, visit })));
  const next = useRef(rows.length);
  return (
    <div className="space-y-3">
      {rows.map(({ key, visit }, i) => (
        <div key={key} className="flex items-end gap-2">
          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 sm:gap-4">
            <div>
              <label className="label font-semibold" htmlFor={`${id}-next-${i}`}>{i ? `Next visit ${i + 1}` : "Next visit date"}</label>
              <input className="input" id={`${id}-next-${i}`} name="visit-date" type="date" defaultValue={visit.at} />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-for-${i}`}>For</label>
              <input className="input" id={`${id}-for-${i}`} name="visit-for" list="rx-procedures" dir="auto" placeholder="Check-up or treatment" defaultValue={visit.treatment ?? ""} />
            </div>
          </div>
          <button type="button" aria-label={`Remove next visit ${i + 1}`} title="Remove" onClick={() => setRows(rows.filter((row) => row.key !== key))} className="grid size-10 shrink-0 place-items-center rounded-full text-brand-700 hover:bg-brand-100"><Trash2 size={17} /></button>
        </div>
      ))}
      <button type="button" className="btn-primary" onClick={() => setRows([...rows, { key: next.current++, visit: { at: "", treatment: null } }])}><Plus size={16} /> Add next visit</button>
    </div>
  );
}
