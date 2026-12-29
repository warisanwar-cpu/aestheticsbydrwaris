"use client";

import { useEffect, useRef, useState } from "react";

type Point = { label: string; chats: number; visits: number };
const SERIES = [
  { key: "chats", name: "Patients who messaged", color: "#ef5824" },
  { key: "visits", name: "Appointments", color: "#2a78d6" },
] as const;
const HEIGHT = 240;
const PAD = { top: 12, right: 16, bottom: 28, left: 40 };

function niceMax(value: number) {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10_000].find((s) => s * 4 >= value) ?? Math.ceil(value / 4);
  return step * 4;
}

export function TrendChart({ points, heading }: { points: Point[]; heading: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const max = niceMax(Math.max(1, ...points.flatMap((p) => [p.chats, p.visits])));
  const plot = Math.max(width - PAD.left - PAD.right, 1);
  const x = (i: number) => PAD.left + (points.length > 1 ? (i / (points.length - 1)) * plot : plot / 2);
  const y = (n: number) => PAD.top + (1 - n / max) * (HEIGHT - PAD.top - PAD.bottom);
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(plot / 80))));
  const move = (delta: number) =>
    setHover((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length - 1) + delta)));
  const active = hover === null ? null : points[hover];

  return (
    <div className="p-4">
      <ul className="mb-2 flex flex-wrap gap-4 text-sm">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded" style={{ background: s.color }} />
            {s.name}
          </li>
        ))}
      </ul>
      <div
        ref={box}
        className="relative"
        role="group"
        aria-label="Chart. Use the left and right arrow keys to read each point."
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") move(-1);
          if (event.key === "ArrowRight") move(1);
        }}
        onBlur={() => setHover(null)}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(event) => {
          const left = event.clientX - event.currentTarget.getBoundingClientRect().left - PAD.left;
          setHover(Math.min(points.length - 1, Math.max(0, Math.round((left / plot) * (points.length - 1)))));
        }}
      >
        <svg width={width} height={HEIGHT} className="block max-w-full" aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => {
            const value = (max / 4) * i;
            return (
              <g key={i}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(value)} y2={y(value)} stroke="#e7e5e4" />
                <text x={PAD.left - 8} y={y(value) + 4} textAnchor="end" className="fill-muted text-xs tabular-nums">{value.toLocaleString("en")}</text>
              </g>
            );
          })}
          {points.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={p.label} x={x(i)} y={HEIGHT - 8} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} className="fill-muted text-xs">{p.label}</text>
            ) : null,
          )}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="#a8a29e" />}
          {SERIES.map((s) => (
            <g key={s.key}>
              {points.length > 1 && (
                <path fill={s.color} opacity={0.1} d={`M${x(0)},${y(0)} ${points.map((p, i) => `L${x(i)},${y(p[s.key])}`).join(" ")} L${x(points.length - 1)},${y(0)} Z`} />
              )}
              <polyline fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" points={points.map((p, i) => `${x(i)},${y(p[s.key])}`).join(" ")} />
              {(hover !== null || points.length === 1) && (
                <circle cx={x(hover ?? 0)} cy={y(points[hover ?? 0][s.key])} r={4} fill={s.color} stroke="white" strokeWidth={2} />
              )}
            </g>
          ))}
        </svg>
        {active && hover !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-2 z-10 rounded-md border border-line bg-white px-3 py-2 text-xs whitespace-nowrap shadow-sm"
            style={x(hover) > width / 2 ? { right: width - x(hover) + 10 } : { left: x(hover) + 10 }}
          >
            <p className="mb-1 text-muted">{active.label}</p>
            {SERIES.map((s) => (
              <p key={s.key} className="flex items-center gap-2">
                <span className="h-0.5 w-3" style={{ background: s.color }} />
                <strong>{active[s.key].toLocaleString("en")}</strong> {s.name}
              </p>
            ))}
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted">Show as table</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead><tr><th className="py-1 font-medium">{heading}</th>{SERIES.map((s) => <th key={s.key} className="py-1 font-medium">{s.name}</th>)}</tr></thead>
            <tbody>{points.map((p) => <tr key={p.label} className="border-t border-line"><td className="py-1">{p.label}</td><td>{p.chats}</td><td>{p.visits}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
