"use client";

import { useEffect } from "react";
import { markRead } from "@/app/(app)/actions";

/** Marks the open chat as read, once somebody is really looking at the page. */
export function MarkRead({ patientId, messageId }: { patientId: number; messageId: number }) {
  useEffect(() => {
    const mark = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", mark);
      markRead(patientId, messageId).catch(() => {}); // Tried again with the next message or visit.
    };
    document.addEventListener("visibilitychange", mark);
    mark();
    return () => document.removeEventListener("visibilitychange", mark);
  }, [patientId, messageId]);
  return null;
}
