import { QuickForm } from "@/components/quick-form";
import { Banknote, Syringe } from "lucide-react";
import Link from "next/link";
import { addPayment, addProcedure, deletePayment, saveProcedure } from "@/app/(app)/actions";
import { TREATMENTS } from "@/lib/ai-labels";
import { METHODS, pkr } from "@/lib/money";
import type { Care } from "@/lib/queries";
import { formatDate, formatDateTime, formatTime, REPEATS, toClinicInput } from "@/lib/time";
import { ActionForm } from "./action-form";
import type { AppointmentRow } from "./appointment-list";
import { Empty, Section, StatusBadge } from "./ui";

type Plan = Care["procedures"][number];
const planLabels: Record<Plan["status"], string> = { active: "In progress", completed: "Completed", stopped: "Stopped" };
const planTones: Record<Plan["status"], string> = { active: "bg-violet-100 text-violet-800", completed: "bg-green-100 text-green-800", stopped: "bg-ink/8 text-ink" };

function PlanFields({ plan }: { plan?: Plan }) {
  const id = plan ? `plan${plan.id}` : "new";
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${id}-name`}>Procedure</label>
          <input className="input" id={`${id}-name`} name="procedure" list="treatments" defaultValue={plan?.name} required />
          <datalist id="treatments">{TREATMENTS.map((name) => <option key={name} value={name} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor={`${id}-doctor`}>Doctor</label>
          <input className="input" id={`${id}-doctor`} name="doctor" list="doctors" defaultValue={plan?.doctor ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-price`}>Total price (PKR)</label>
          <input className="input" id={`${id}-price`} name="price" inputMode="numeric" placeholder="Leave empty if not agreed" defaultValue={plan?.price ?? ""} />
        </div>
        {plan ? (
          <div>
            <label className="label" htmlFor={`${id}-status`}>Status</label>
            <select className="input" id={`${id}-status`} name="status" defaultValue={plan.status}>
              {Object.entries(planLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        ) : (
          <>
            <div>
              <label className="label" htmlFor="sessions">Number of sessions</label>
              <input className="input" id="sessions" name="sessions" type="number" min={1} max={50} defaultValue={1} required />
            </div>
            <div>
              <label className="label" htmlFor="firstAt">First session</label>
              <input className="input" id="firstAt" name="firstAt" type="datetime-local" required />
            </div>
            <div>
              <label className="label" htmlFor="repeat">Next sessions</label>
              <select className="input" id="repeat" name="repeat" defaultValue="1w">
                {Object.entries(REPEATS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </>
        )}
      </div>
      <div>
        <label className="label" htmlFor={`${id}-notes`}>Notes about the procedure</label>
        <textarea className="input" id={`${id}-notes`} name="procedureNotes" rows={2} defaultValue={plan?.notes ?? ""} />
      </div>
    </>
  );
}

export function ProceduresSection({ patientId, care, visits, hasVisited }: { patientId: number; care: Care; visits: AppointmentRow[]; hasVisited: boolean }) {
  return (
    <Section title="Procedures and sessions" icon={Syringe} tone="violet">
      {!care.procedures.length && <Empty>{hasVisited ? "No procedures yet." : "Procedures can be added once the client has visited."}</Empty>}
      <ul className="divide-y divide-line">
        {care.procedures.map((plan) => {
          const sessions = visits.filter((visit) => visit.procedureId === plan.id);
          const planned = sessions.filter((session) => session.status !== "cancelled").length;
          const done = sessions.filter((session) => session.status === "visited").length;
          return (
            <li key={plan.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold break-words">{plan.name}{plan.doctor && <span className="font-normal text-muted"> · {plan.doctor}</span>}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${planTones[plan.status]}`}>{planLabels[plan.status]}</span>
              </div>
              <div role="img" aria-label={`${done} of ${planned} sessions done`} className="mt-2 h-2.5 overflow-hidden rounded-full bg-plum/15">
                <div className="h-full rounded-full bg-plum" style={{ width: `${planned ? (done / planned) * 100 : 0}%` }} />
              </div>
              <p className="mt-1.5 text-sm">
                {done} of {planned} sessions done · {pkr(plan.received)} paid
                {plan.price !== null && ` of ${pkr(plan.price)}`}
                {plan.due > 0 && <strong className="text-red-700"> · {pkr(plan.due)} due</strong>}
              </p>
              {plan.notes && <p className="mt-1 text-sm break-words whitespace-pre-wrap text-muted">{plan.notes}</p>}
              <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {sessions.map((session) => (
                  <li key={session.id}>
                    <Link href={`/appointments/${session.id}`} className="tone-soft flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition hover:shadow-md">
                      <span><strong>{session.sessionNo}.</strong> {formatDate(session.startsAt)}, {formatTime(session.startsAt)}</span>
                      <StatusBadge status={session.status} />
                    </Link>
                  </li>
                ))}
              </ul>
              <details className="mt-3 text-sm">
                <summary className="btn btn-sm">Edit procedure</summary>
                <ActionForm action={saveProcedure.bind(null, plan.id)} submit="Save procedure" className="mt-3 space-y-4" keep>
                  <PlanFields plan={plan} />
                  <p className="text-muted">Choosing &quot;Stopped&quot; also cancels the sessions that are still to come.</p>
                </ActionForm>
              </details>
            </li>
          );
        })}
      </ul>
      {hasVisited && (
        <details className="border-t border-line p-4" open={!care.procedures.length}>
          <summary className="btn-primary">Add a procedure</summary>
          <ActionForm action={addProcedure.bind(null, patientId)} submit="Add procedure" className="mt-4 space-y-4">
            <PlanFields />
            <p className="text-sm text-muted">
              Every session gets its own appointment. Open a session to change its date. Add the sessions to Google Calendar too, or the WhatsApp assistant may give those slots to someone else.
            </p>
          </ActionForm>
        </details>
      )}
    </Section>
  );
}

export function PaymentForm({ patientId, visitId = null, procedureId = null, plans }: { patientId: number; visitId?: number | null; procedureId?: number | null; plans: Plan[] }) {
  return (
    <ActionForm action={addPayment.bind(null, patientId, visitId)} submit="Add payment">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="amount">Amount (PKR)</label>
          <input className="input" id="amount" name="amount" inputMode="numeric" required />
        </div>
        <div>
          <label className="label" htmlFor="method">Paid by</label>
          <select className="input" id="method" name="method" defaultValue="cash">
            {Object.entries(METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="paymentFor">Payment for</label>
          <select className="input" id="paymentFor" name="procedureId" defaultValue={procedureId ?? ""}>
            <option value="">Consultation or other</option>
            {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="paidAt">Date</label>
          <input className="input" id="paidAt" name="paidAt" type="datetime-local" defaultValue={toClinicInput(new Date())} required />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="paymentNote">Note</label>
        <input className="input" id="paymentNote" name="paymentNote" placeholder="Receipt number, advance, discount" />
      </div>
    </ActionForm>
  );
}

export function PaymentList({ payments, isAdmin }: { payments: Care["payments"]; isAdmin: boolean }) {
  if (!payments.length) return <Empty>No payments yet.</Empty>;
  return (
    <ul className="divide-y divide-line">
      {payments.toReversed().map((payment) => (
        <li key={payment.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-medium break-words">{payment.procedure ?? "Consultation or other"}</p>
            <p className="text-sm break-words text-muted">
              {[formatDateTime(payment.paidAt), METHODS[payment.method], payment.receiver && `received by ${payment.receiver}`, payment.note].filter(Boolean).join(" · ")}
            </p>
          </div>
          <strong className="text-leaf tabular-nums">{pkr(payment.amount)}</strong>
          {isAdmin && (
            <details className="text-sm">
              <summary className="btn btn-sm">Delete</summary>
              <QuickForm action={deletePayment} done="Payment deleted" className="mt-1">
                <input type="hidden" name="id" value={payment.id} />
                <button className="btn btn-sm">Yes, delete</button>
              </QuickForm>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}

export function PaymentsSection({ patientId, care, isAdmin }: { patientId: number; care: Care; isAdmin: boolean }) {
  return (
    <Section title="Payments" icon={Banknote} tone="gold" aside={care.payments.length > 0 && <strong className="tabular-nums">{pkr(care.received)}</strong>}>
      <PaymentList payments={care.payments} isAdmin={isAdmin} />
      <details className="border-t border-line p-4" open={!care.payments.length}>
        <summary className="btn-primary mb-4">Add a payment</summary>
        <PaymentForm patientId={patientId} plans={care.procedures} />
      </details>
    </Section>
  );
}
