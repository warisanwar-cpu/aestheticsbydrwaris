"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";

export type FormState = { error?: string; success?: string } | null;

/** Form that shows the action's message and keeps what was typed on error. */
export function ActionForm({
  action,
  submit,
  children,
  className = "space-y-4",
  keep = false,
}: {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  submit: string;
  children?: ReactNode;
  className?: string;
  /** Keep the values after saving, for forms that edit something. */
  keep?: boolean;
}) {
  const [state, run, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.success && !keep) form.current?.reset();
  }, [state, keep]);

  return (
    <form
      ref={form}
      action={run}
      className={className}
      onSubmit={(event) => {
        // React clears uncontrolled inputs after a plain form action.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
    >
      {children}
      <button className="btn-primary" disabled={pending}>
        {pending ? "Please wait..." : submit}
      </button>
      {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state?.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
    </form>
  );
}
