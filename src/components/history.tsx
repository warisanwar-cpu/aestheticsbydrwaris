import { Banknote, CalendarCheck, MessageCircle, NotebookPen, Phone, Pill, Syringe, type LucideIcon } from "lucide-react";
import { pkr } from "@/lib/money";
import type { HistoryEvent } from "@/lib/patient-file";
import { formatDateTime } from "@/lib/time";

const looks: Record<HistoryEvent["type"], { icon: LucideIcon; tone: string }> = {
  Inquiry: { icon: MessageCircle, tone: "tone-orange" },
  Call: { icon: Phone, tone: "tone-blue" },
  Visit: { icon: CalendarCheck, tone: "tone-green" },
  Procedure: { icon: Syringe, tone: "tone-violet" },
  Prescription: { icon: Pill, tone: "tone-green" },
  Payment: { icon: Banknote, tone: "tone-gold" },
  Note: { icon: NotebookPen, tone: "tone-grey" },
};

/** Newest first. */
export function History({ events }: { events: HistoryEvent[] }) {
  return (
    <ol className="max-h-[36rem] overflow-y-auto p-4">
      {events.toReversed().map((event) => {
        const { icon: Icon, tone } = looks[event.type];
        return (
          <li key={event.key} className="group relative flex gap-3 pb-4 last:pb-0">
            <span aria-hidden className="absolute top-9 bottom-0 left-4 w-px bg-line group-last:hidden" />
            <span className={`tone-solid grid size-8 shrink-0 place-items-center rounded-full ${tone}`}><Icon size={15} aria-hidden /></span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="flex flex-wrap justify-between gap-x-3">
                <span className="min-w-0 font-semibold break-words whitespace-pre-wrap">{event.title}</span>
                {event.amount !== undefined && <strong className="text-leaf tabular-nums">{pkr(event.amount)}</strong>}
              </p>
              {event.detail && <p className="break-words whitespace-pre-wrap">{event.detail}</p>}
              <p className="text-xs text-muted">{[event.type, event.status, formatDateTime(event.at), event.person].filter(Boolean).join(" · ")}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
