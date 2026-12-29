import { Empty } from "./ui";

const R = 42;
const LENGTH = 2 * Math.PI * R;

/** Parts of a whole. Every part is named with its number, so colour is never the only clue. */
export function Donut({ parts, unit, empty }: { parts: { label: string; n: number; color: string }[]; unit: string; empty: string }) {
  const total = parts.reduce((sum, part) => sum + part.n, 0);
  if (!total) return <Empty>{empty}</Empty>;
  const shown = parts.filter((part) => part.n > 0);
  const gap = shown.length > 1 ? 2 : 0;
  const before = (i: number) => shown.slice(0, i).reduce((sum, part) => sum + part.n, 0);
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4 p-5">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
          {shown.map((part, i) => (
            <circle
              key={part.label}
              cx={50}
              cy={50}
              r={R}
              fill="none"
              stroke={part.color}
              strokeWidth={14}
              strokeDasharray={`${Math.max((part.n / total) * LENGTH - gap, 0.5)} ${LENGTH}`}
              strokeDashoffset={-(before(i) / total) * LENGTH}
              className="transition-opacity hover:opacity-75"
            >
              <title>{`${part.label}: ${part.n.toLocaleString("en")} (${Math.round((part.n / total) * 100)}%)`}</title>
            </circle>
          ))}
        </svg>
        <p className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl leading-none font-bold tabular-nums">{total.toLocaleString("en")}</span>
          <span className="mt-1 max-w-20 text-xs leading-tight text-muted">{unit}</span>
        </p>
      </div>
      <ul className="min-w-44 flex-1 space-y-2 text-sm">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center gap-2.5">
            <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: part.color }} />
            <span className="flex-1">{part.label}</span>
            <strong className="tabular-nums">{part.n.toLocaleString("en")}</strong>
            <span className="w-10 text-right text-muted tabular-nums">{Math.round((part.n / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
