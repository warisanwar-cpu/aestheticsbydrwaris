import { Empty } from "./ui";

export type Outcome = { label: string; came: number; scheduled: number; no_show: number; cancelled: number };
const SERIES = [
  { key: "came", name: "Came to the clinic", color: "#2f8f4e" },
  { key: "scheduled", name: "Not marked yet", color: "#2a78d6" },
  { key: "no_show", name: "No-show", color: "#e0901f" },
  { key: "cancelled", name: "Cancelled", color: "#b8b0aa" },
] as const;
const PLOT = 180;

/** Appointments per week or month, split by what happened to them. */
export function StackedColumns({ points, heading }: { points: Outcome[]; heading: string }) {
  const total = (p: Outcome) => p.came + p.scheduled + p.no_show + p.cancelled;
  const max = Math.max(...points.map(total), 0);
  if (!max) return <Empty>No appointments in this period.</Empty>;
  const labelEvery = Math.ceil(points.length / 12);
  return (
    <div className="p-4">
      <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ background: s.color }} /> {s.name}
          </li>
        ))}
      </ul>
      <div className="flex items-end border-b border-line" style={{ height: PLOT + 72 }}>
        {points.map((p, i) => (
          <div key={p.label} tabIndex={0} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-0.5">
            {total(p) > 0 && <span className="text-xs font-semibold tabular-nums">{total(p)}</span>}
            {[...SERIES].reverse().map((s) =>
              p[s.key] ? (
                <span key={s.key} className="w-3/5 max-w-6 group-hover:opacity-80 first-of-type:rounded-t" style={{ height: Math.max(2, (p[s.key] / max) * PLOT), background: s.color }} />
              ) : null,
            )}
            <span className={`pointer-events-none absolute top-0 z-10 hidden rounded-md border border-line bg-white px-3 py-2 text-xs whitespace-nowrap shadow-sm group-hover:block group-focus:block ${i > points.length / 2 ? "right-1/2" : "left-1/2"}`}>
              <span className="block text-muted">{p.label}</span>
              {SERIES.map((s) => (
                <span key={s.key} className="block"><strong>{p[s.key]}</strong> {s.name}</span>
              ))}
            </span>
          </div>
        ))}
      </div>
      <div aria-hidden className="flex text-xs text-muted">
        {points.map((p, i) => (
          <span key={p.label} className="min-w-0 flex-1 pt-1 text-center whitespace-nowrap">{i % labelEvery === 0 ? p.label : ""}</span>
        ))}
      </div>
      <details className="mt-3 text-sm">
        <summary className="text-muted">Show as table</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead><tr>{[heading, ...SERIES.map((s) => s.name)].map((name) => <th key={name} className="py-1 pr-3 font-medium">{name}</th>)}</tr></thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.label} className="border-t border-line">
                  <td className="py-1">{p.label}</td>
                  {SERIES.map((s) => <td key={s.key}>{p[s.key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
