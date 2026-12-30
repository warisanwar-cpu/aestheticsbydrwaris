"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { toast } from "./toasts";

export type FormState = { error?: string; success?: string } | null;

function announce(news: { current: FormState }) {
  const result = news.current;
  news.current = null;
  if (result?.success) toast(result.success);
  else if (result?.error) toast("Not saved. See the note under the form.", false);
}

/** Form that shows the action's message and keeps what was typed on error. */
export function ActionForm({
  action,
  submit,
  wide = false,
  children,
  className = "space-y-4",
  keep = false,
}: {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  submit: string;
  /** The button fills the form's width. */
  wide?: boolean;
  children?: ReactNode;
  className?: string;
  /** Keep the values after saving, for forms that edit something. */
  keep?: boolean;
}) {
  const news = useRef<FormState>(null);
  const shown = useRef(false);
  const [state, run, pending] = useActionState(async (before: FormState, data: FormData) => {
    const result = await action(before, data);
    news.current = result;
    if (!shown.current) announce(news);
    return result;
  }, null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.success && !keep) form.current?.reset();
    // After the reset, so nothing typed on seeing the message is lost.
    announce(news);
  }, [state, keep]);

  useEffect(() => {
    shown.current = true;
    return () => {
      // A save can replace this form, before the effect above has seen the result.
      shown.current = false;
      announce(news);
    };
  }, []);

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
      <button className={`btn-primary ${wide ? "min-h-12! w-full text-base!" : ""}`} disabled={pending}>
        {pending ? "Please wait..." : submit}
      </button>
      {state?.error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{state.error}</p>}
    </form>
  );
}
