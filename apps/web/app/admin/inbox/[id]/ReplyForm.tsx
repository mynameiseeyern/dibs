"use client";

import { useActionState, useEffect, useRef } from "react";
import * as Button from "@/components/ui/button";
import * as Textarea from "@/components/ui/textarea";

type Result = { error?: string; ok?: boolean };

/** Ee's reply. Clears itself once it's sent. */
export function ReplyForm({ action }: { action: (prev: Result, form: FormData) => Promise<Result> }) {
  const [state, send, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} action={send} className="flex flex-col gap-2">
      <Textarea.Root name="body" rows={4} placeholder="Reply…" required maxLength={2000} aria-label="Reply" />
      {state.error && <p className="paragraph-sm text-error-base">{state.error}</p>}
      <Button.Root type="submit" disabled={pending} block>
        {pending ? "Sending…" : "Send reply"}
      </Button.Root>
    </form>
  );
}
