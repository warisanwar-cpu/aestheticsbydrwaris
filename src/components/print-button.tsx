"use client";

import { Printer } from "lucide-react";
import { useEffect } from "react";

/** `now` opens the browser's print window at once, where "Save as PDF" is the first choice. */
export function PrintButton({ now = false }: { now?: boolean }) {
  useEffect(() => {
    if (!now) return;
    // Wait for the logo and the fonts, or they could be missing in the PDF.
    let open = true;
    const images = [...document.images].map((image) => image.decode().catch(() => {}));
    Promise.all([document.fonts.ready, ...images]).then(() => {
      if (open) window.print();
    });
    return () => {
      open = false;
    };
  }, [now]);
  return <button type="button" className="btn-primary" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button>;
}
