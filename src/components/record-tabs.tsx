"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";

/** Opens a form that is folded away and brings it into view. */
function reveal(place: string) {
  const element = document.getElementById(place);
  if (element instanceof HTMLDetailsElement) element.open = true;
  element?.scrollIntoView();
}

/** Switches the tab without asking the server: everything is already on the page. */
export function TabLink({ to, className, current, children }: { to: string; className: string; current?: boolean; children: ReactNode }) {
  const open = (event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (new URLSearchParams(location.search).get("tab") === to) reveal(to);
    else window.history.pushState(null, "", `?tab=${to}`);
  };
  return <a href={`?tab=${to}`} onClick={open} aria-current={current ? "page" : undefined} className={className}>{children}</a>;
}

export type RecordTab = {
  key: string;
  label: string;
  icon: ReactNode;
  /** Its colour, e.g. "tone-blue". */
  tone: string;
  count?: number;
  /** Ids inside this tab that a link can lead to, e.g. "?tab=book". */
  places?: string[];
  content: ReactNode;
};

/**
 * The open tab is in the address (?tab=prescriptions), so links lead to it and Back works.
 * Closed tabs stay on the page, hidden: text typed into one is still there later.
 */
export function RecordTabs({ tabs }: { tabs: RecordTab[] }) {
  const wanted = useSearchParams().get("tab");
  const top = useRef<HTMLDivElement>(null);
  const open = (tabs.find((tab) => tab.key === wanted || (wanted && tab.places?.includes(wanted))) ?? tabs[0]).key;

  useEffect(() => {
    if (wanted && document.getElementById(wanted)) reveal(wanted);
    else if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  }, [wanted]);

  return (
    <div ref={top} className="scroll-mt-20">
      <nav aria-label="Record" className="card sticky top-[4.75rem] z-10 mb-5 flex gap-1 overflow-x-auto rounded-2xl! p-1.5">
        {tabs.map((tab) => (
          <TabLink
            key={tab.key}
            to={tab.key}
            current={tab.key === open}
            className={`flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition ${tab.tone} ${tab.key === open ? "tone-solid shadow" : "tone-soft text-ink hover:shadow-md"}`}
          >
            <span className={tab.key === open ? "" : "text-(--tile)"}>{tab.icon}</span>
            {tab.label}
            {Boolean(tab.count) && <span className={`rounded-full px-2 text-xs font-bold tabular-nums ${tab.key === open ? "bg-white text-ink" : "tone-solid"}`}>{tab.count}</span>}
          </TabLink>
        ))}
      </nav>
      {tabs.map((tab) => (
        <div key={tab.key} data-tab={tab.key} hidden={tab.key !== open}>{tab.content}</div>
      ))}
    </div>
  );
}
