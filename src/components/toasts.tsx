"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useEffect, useState } from "react";

type Toast = { id: number; text: string; ok: boolean };
const EVENT = "crm-toast";
const SHOW_MS = 4500;

/** Shows a short message on top of the page. Works from any client code. */
export const toast = (text: string, ok = true) => window.dispatchEvent(new CustomEvent(EVENT, { detail: { text, ok } }));

export function Toasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    let next = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const show = (event: Event) => {
      const item = { id: next++, ...(event as CustomEvent<Omit<Toast, "id">>).detail };
      setToasts((shown) => [...shown, item].slice(-3));
      const timer = setTimeout(() => {
        timers.delete(timer);
        setToasts((shown) => shown.filter((other) => other.id !== item.id));
      }, SHOW_MS);
      timers.add(timer);
    };
    window.addEventListener(EVENT, show);
    return () => {
      window.removeEventListener(EVENT, show);
      timers.forEach(clearTimeout);
    };
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-20 z-50 flex flex-col items-center gap-2 sm:left-auto sm:items-end print:hidden">
      {toasts.map((item) => (
        <div key={item.id} className={`tone-solid pointer-events-auto flex max-w-sm animate-reveal items-center gap-2.5 rounded-2xl py-2.5 pr-2 pl-3.5 text-sm font-semibold shadow-xl ${item.ok ? "tone-green" : "tone-red"}`}>
          {item.ok ? <CircleCheck size={19} aria-hidden className="shrink-0" /> : <CircleAlert size={19} aria-hidden className="shrink-0" />}
          <p className="min-w-0 break-words">{item.text}</p>
          <button type="button" aria-label="Close message" onClick={() => setToasts((shown) => shown.filter((other) => other.id !== item.id))} className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-white/20"><X size={15} /></button>
        </div>
      ))}
    </div>
  );
}
