"use client";

import { MessageCircle, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const CHECK_MS = 3000;
// Also reload now and then without a change: "today" and past bookings move with the clock.
const ANYWAY_MS = 60_000;

const TYPING_MS = 1500;
const POPUP_MS = 10_000;
// One failed check is only a hiccup, e.g. while a new version starts.
const OFFLINE_AFTER = 3;

type News = { id: number; patientId: number; from: string; body: string };

/**
 * Updates the page as soon as something changes. What the user has typed stays:
 * a refresh only replaces the data around it. After a deploy, or once signed out,
 * a refresh would load a whole new page, so that waits for unsaved forms.
 */
export function LiveRefresh({ version: loaded }: { version: string }) {
  const router = useRouter();
  // What the page showed when it opened, so nothing that arrives before the first check is missed.
  const [first] = useState(loaded);
  const [online, setOnline] = useState(true);
  const [news, setNews] = useState<News[]>([]);

  useEffect(() => {
    let known = first;
    let server: number | null = null;
    let typedAt = 0;
    const unsaved = new Set<HTMLFormElement>();
    const hasUnsaved = () => [...unsaved].some((form) => form.isConnected);
    const onInput = (event: Event) => {
      typedAt = Date.now();
      const form = (event.target as HTMLInputElement).form;
      if (form) unsaved.add(form);
    };
    const onSubmit = (event: Event) => unsaved.delete(event.target as HTMLFormElement);
    let refreshedAt = Date.now();
    let busy = false;
    let failed = 0;
    let newest: number | null = null;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const connected = (ok: boolean) => {
      failed = ok ? 0 : failed + 1;
      setOnline(failed < OFFLINE_AFTER);
    };
    const announce = (latest: News[]) => {
      const open = location.pathname === "/inbox" ? new URLSearchParams(location.search).get("chat") : null;
      // Whoever has opened the chat needs no popup about it.
      if (open) setNews((shown) => (shown.some((item) => String(item.patientId) === open) ? shown.filter((item) => String(item.patientId) !== open) : shown));
      const seen = newest;
      newest = Math.max(newest ?? 0, ...latest.map((item) => item.id));
      if (seen === null) return; // Already there when the page opened.
      const fresh = latest.filter((item) => item.id > seen && String(item.patientId) !== open);
      if (!fresh.length) return;
      // One popup per person, newest on top.
      setNews((shown) => [...fresh, ...shown].filter((item, i, all) => all.findIndex((other) => other.patientId === item.patientId) === i).slice(0, 3));
      const timer = setTimeout(() => {
        timers.delete(timer);
        setNews((shown) => shown.filter((item) => !fresh.some((old) => old.id === item.id)));
      }, POPUP_MS);
      timers.add(timer);
    };
    const check = async () => {
      if (busy || document.visibilityState !== "visible" || Date.now() - typedAt < TYPING_MS) return;
      busy = true;
      try {
        const response = await fetch("/api/version", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (response.ok) {
          const { version, started, latest } = await response.json();
          announce(latest);
          server ??= started;
          const wait = Date.now() - typedAt < TYPING_MS || (started !== server && hasUnsaved());
          if (wait) return connected(true);
          server = started;
          if (version !== known || Date.now() - refreshedAt > ANYWAY_MS) {
            refreshedAt = Date.now();
            router.refresh();
          }
          known = version;
        } else if (response.status === 401 && !hasUnsaved()) router.refresh(); // Signed out: this leads to the login page.
        connected(response.ok);
      } catch {
        connected(false);
      } finally {
        busy = false;
      }
    };
    check();
    const timer = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    document.addEventListener("input", onInput);
    document.addEventListener("submit", onSubmit);
    return () => {
      clearInterval(timer);
      timers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", check);
      document.removeEventListener("input", onInput);
      document.removeEventListener("submit", onSubmit);
    };
  }, [router, first]);

  return (
    <>
    {/* Outside the header, which has its own stacking and would trap a fixed box. */}
    {news.length > 0 && createPortal(
      <div role="status" className="fixed right-4 bottom-4 z-50 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2 print:hidden">
        {news.map((item) => (
          <div key={item.id} className="card flex animate-reveal items-center gap-3 rounded-2xl! border-l-4! border-l-green-600! p-3">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-green-600 text-white"><MessageCircle size={18} /></span>
            <Link href={`/inbox?chat=${item.patientId}`} onClick={() => setNews((shown) => shown.filter((other) => other.id !== item.id))} className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">New message: {item.from}</span>
              <span className="line-clamp-2 text-sm break-words text-muted">{item.body}</span>
            </Link>
            <button type="button" aria-label="Close" onClick={() => setNews((shown) => shown.filter((other) => other.id !== item.id))} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-brand-50"><X size={16} /></button>
          </div>
        ))}
      </div>, document.body)}
    <span
      title={online ? "New data appears by itself" : "No connection. Trying again."}
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${online ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900"}`}
    >
      <span aria-hidden className={`size-2 rounded-full ${online ? "animate-pulse bg-green-600" : "bg-amber-600"}`} />
      {online ? "Live" : "Offline"}
    </span>
    </>
  );
}
