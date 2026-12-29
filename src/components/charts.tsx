import { Empty } from "./ui";

const share = (n: number, total: number) => `${Math.round((n / total) * 100)}%`;

/** Horizontal bars in the colour of their section, every value labelled. `total` turns the hover text into a share of it. */
export function Bars({ items, total, unit, empty }: { items: { label: string; n: number }[]; total: number; unit: string; empty: string }) {
  const max = Math.max(...items.map((item) => item.n), 0);
  if (!max) return <Empty>{empty}</Empty>;
  return (
    <ul className="space-y-1 p-4">
      {items.map(({ label, n }) => (
        <li
          key={label}
          tabIndex={0}
          className="group relative grid grid-cols-[minmax(7rem,38%)_1fr] items-center gap-3 rounded-md py-1 text-sm hover:bg-brand-50"
        >
          <span className="break-words">{label}</span>
          <span className="flex items-center gap-2">
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span
                className="h-4 rounded-r bg-(--tone,var(--color-brand-500)) group-hover:brightness-90"
                style={{ width: `max(${n ? 2 : 0}px, calc((100% - 3rem) * ${n / max}))` }}
              />
              <span className="font-medium tabular-nums">{n.toLocaleString("en")}</span>
            </span>
          </span>
          <span className="pointer-events-none absolute right-2 bottom-full z-10 hidden rounded-md border border-line bg-white px-2 py-1 text-xs shadow-sm group-hover:block group-focus:block">
            <strong>{share(n, total)}</strong> of {total.toLocaleString("en")} {unit}
          </span>
        </li>
      ))}
    </ul>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hour = (h: number) => `${h % 12 || 12}${h % 24 < 12 ? "am" : "pm"}`;

/** Messages or visits by weekday and two-hour slot. Darker means more. */
export function BusyHours({ cells, unit }: { cells: { weekday: number; slot: number; n: number }[]; unit: string }) {
  const max = Math.max(...cells.map((cell) => cell.n), 0);
  if (!max) return <Empty>No {unit} in this period.</Empty>;
  const slots = Array.from({ length: 12 }, (_, slot) => slot);
  const value = (day: number, slot: number) => cells.find((cell) => cell.weekday === day + 1 && cell.slot === slot)?.n ?? 0;
  return (
    <div className="p-4">
      <div className="overflow-x-auto pt-9">
        <table className="w-full min-w-[32rem] table-fixed border-separate border-spacing-0.5 text-xs">
          <caption className="sr-only">{unit} by weekday and time</caption>
          <thead>
            <tr>
              <th className="w-10"><span className="sr-only">Day</span></th>
              {slots.map((slot) => <th key={slot} scope="col" className="pb-1 text-left font-normal text-muted">{hour(slot * 2)}</th>)}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((name, day) => (
              <tr key={name}>
                <th scope="row" className="text-left font-normal text-muted">{name}</th>
                {slots.map((slot) => {
                  const n = value(day, slot);
                  return (
                    <td key={slot} className="group relative h-7 p-0">
                      <span
                        className="block h-full rounded-sm group-hover:outline-2 group-hover:outline-ink"
                        style={{ background: n ? `color-mix(in oklab, #a9360d ${Math.round(12 + (n / max) * 88)}%, white)` : "#f5f5f4" }}
                      />
                      <span className="sr-only">{n}</span>
                      <span aria-hidden className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md border border-line bg-white px-2 py-1 whitespace-nowrap shadow-sm group-hover:block ${slot > 7 ? "right-0" : "left-0"}`}>
                        <strong>{n.toLocaleString("en")}</strong> {name}, {hour(slot * 2)} to {hour(slot * 2 + 2)}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted">
        <span>0</span>
        <span className="h-2 w-28 rounded-full" style={{ background: "linear-gradient(to right in oklab, #f5f5f4, #a9360d)" }} />
        <span>{max.toLocaleString("en")} {unit}</span>
      </div>
    </div>
  );
}
