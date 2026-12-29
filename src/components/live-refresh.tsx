"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const CHECK_MS = 3000;
// Also reload now and then without a change: "today" and past bookings move with the clock.
const ANYWAY_MS = 60_000;

const TYPING_MS = 1500;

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
    const check = async () => {
      if (busy || document.visibilityState !== "visible" || Date.now() - typedAt < TYPING_MS) return;
      busy = true;
      try {
        const response = await fetch("/api/version", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (response.ok) {
          const { version, started } = await response.json();
          server ??= started;
          const wait = Date.now() - typedAt < TYPING_MS || (started !== server && hasUnsaved());
          if (wait) return setOnline(true);
          server = started;
          if (version !== known || Date.now() - refreshedAt > ANYWAY_MS) {
            refreshedAt = Date.now();
            router.refresh();
          }
          known = version;
        } else if (response.status === 401 && !hasUnsaved()) router.refresh(); // Signed out: this leads to the login page.
        setOnline(response.ok);
      } catch {
        setOnline(false);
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
      document.removeEventListener("visibilitychange", check);
      document.removeEventListener("input", onInput);
      document.removeEventListener("submit", onSubmit);
    };
  }, [router, first]);

  return (
    <span
      title={online ? "New data appears by itself" : "No connection. Trying again."}
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${online ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900"}`}
    >
      <span aria-hidden className={`size-2 rounded-full ${online ? "animate-pulse bg-green-600" : "bg-amber-600"}`} />
      {online ? "Live" : "Offline"}
    </span>
  );
}
