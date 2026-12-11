"use client";

import { useActionState, useEffect } from "react";
import { PayField } from "@/components/PayField";
import { FormError } from "@/components/Field";
import * as Button from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { PayMethod } from "@dibs/shared/pay-methods";
import { savePayAction } from "./pay-actions";

/** How people pay you back: filled in on every bill you add, and changing it on a bill saves it here. */
export function PayDetails({ region, saved }: { region: string | null; saved: { method: PayMethod; value: string } | null }) {
  const [state, action, pending] = useActionState(savePayAction, undefined);
  useEffect(() => {
    if (state?.ok) toast.success("Saved");
  }, [state]);
  return (
    <form action={action} className="flex flex-col gap-3">
      <PayField id="account-payid" region={region} initial={saved} hint="Filled in when you add a bill. Only people on that bill see it, and the app never touches the money. Clear it to remove it." />
      <FormError error={state?.error} />
      <Button.Root variant="neutral" mode="lighter" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button.Root>
    </form>
  );
}
