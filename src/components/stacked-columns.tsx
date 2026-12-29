import { Empty } from "./ui";

type Series = { key: string; name: string; color: string };
type Point = { label: string; counts: Record<string, number> };
export const OUTCOMES: Series[] = [
  { key: "came", name: "Came to the clinic", color: "#2f8f4e" },
  { key: "scheduled", name: "Not marked yet", color: "#2a78d6" },
  { key: "no_show", name: "No-show", color: "#e0901f" },
  { key: "cancelled", name: "Cancelled", color: "#b8b0aa" },
];
const PLOT = 180;

/** One column per day, week or month, split into `series`. */
export function StackedColumns({ points, heading, series, empty }: { points: Point[]; heading: string; series: Series[]; empty: string }) {
  const total = (p: Point) => series.reduce((sum, s) => sum + p.counts[s.key], 0);
  const max = Math.max(...points.map(total), 0);
  if (!max) return <Empty>{empty}</Empty>;
  const labelEvery = Math.ceil(points.length / 12);
  return (
    <div className="p-4">
      <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ background: s.color }} /> {s.name}
          </li>
        ))}
      </ul>
      <div className="flex items-end border-b border-line" style={{ height: PLOT + 72 }}>
        {points.map((p, i) => (
          <div key={p.label} tabIndex={0} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-0.5">
            {total(p) > 0 && <span className="text-xs font-semibold tabular-nums">{total(p)}</span>}
            {[...series].reverse().map((s) =>
              p.counts[s.key] ? (
                <span key={s.key} className="w-3/5 max-w-6 group-hover:opacity-80 first-of-type:rounded-t" style={{ height: Math.max(2, (p.counts[s.key] / max) * PLOT), background: s.color }} />
              ) : null,
            )}
            <span className={`pointer-events-none absolute top-0 z-10 hidden rounded-md border border-line bg-white px-3 py-2 text-xs whitespace-nowrap shadow-sm group-hover:block group-focus:block ${i > points.length / 2 ? "right-1/2" : "left-1/2"}`}>
              <span className="block text-muted">{p.label}</span>
              {series.map((s) => (
                <span key={s.key} className="block"><strong>{p.counts[s.key]}</strong> {s.name}</span>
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
            <thead><tr>{[heading, ...series.map((s) => s.name)].map((name) => <th key={name} className="py-1 pr-3 font-medium">{name}</th>)}</tr></thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.label} className="border-t border-line">
                  <td className="py-1">{p.label}</td>
                  {series.map((s) => <td key={s.key}>{p.counts[s.key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
