import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

/** "13 to 24 of 230" with Previous and Next. Shows nothing when one page is enough. */
export function Pages({ page, size, total, link }: { page: number; size: number; total: number; link: (page: number) => string }) {
  if (total <= size) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm">
      <span className="text-muted tabular-nums">{(page - 1) * size + 1} to {Math.min(page * size, total)} of {total.toLocaleString("en")}</span>
      <span className="flex gap-2">
        {page > 1 && <Link className="btn btn-sm" href={link(page - 1)} scroll={false}><ChevronLeft size={14} /> Previous</Link>}
        {page * size < total && <Link className="btn btn-sm" href={link(page + 1)} scroll={false}>Next <ChevronRight size={14} /></Link>}
      </span>
    </div>
  );
}
