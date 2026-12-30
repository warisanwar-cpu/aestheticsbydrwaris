"use client";

import { useState } from "react";
import { QuickForm } from "./quick-form";
import { markMany } from "@/app/(app)/actions";

const BULK_FORM = "bulk-mark";

/** Marks many ticked appointments at once. The tick boxes point here with form="bulk-mark". */
export function BulkBar() {
  const [all, setAll] = useState(false);
  return (
    <QuickForm id={BULK_FORM} action={markMany} done="Saved" className="tone-soft flex flex-wrap items-center gap-2 border-b border-line p-3">
      <label className="mr-2 flex min-h-10 items-center gap-2 px-1 text-sm font-medium">
        <input
          type="checkbox"
          className="size-4 accent-brand-600"
          checked={all}
          onChange={(event) => {
            setAll(event.target.checked);
            document.querySelectorAll<HTMLInputElement>(`input[form="${BULK_FORM}"]`).forEach((box) => (box.checked = event.target.checked));
          }}
        />
        Select all
      </label>
      <button name="status" value="visited" className="btn-primary">Mark as visited</button>
      <button name="status" value="no_show" className="btn">Mark as no-show</button>
    </QuickForm>
  );
}
