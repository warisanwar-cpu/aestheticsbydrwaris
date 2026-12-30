"use client";

import { unstable_rethrow } from "next/navigation";
import type { ComponentProps } from "react";
import type { FormState } from "./action-form";
import { toast } from "./toasts";

/** A form that is only a button. Says `done` once the action worked, or what the action itself reports. */
export function QuickForm({ action, done, ...rest }: Omit<ComponentProps<"form">, "action"> & { action: (data: FormData) => Promise<FormState | void>; done: string }) {
  const run = async (data: FormData) => {
    try {
      const result = await action(data);
      if (result?.error) toast(result.error, false);
      else toast(result?.success ?? done);
    } catch (err) {
      unstable_rethrow(err);
      toast("That did not work. Check the connection and try again.", false);
    }
  };
  return <form action={run} {...rest} />;
}
