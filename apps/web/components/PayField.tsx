"use client";

import { useState } from "react";
import { defaultMethod, METHOD, methodsFor, type PayMethod } from "@dibs/shared/pay-methods";
import * as Hint from "@/components/ui/hint";
import * as Input from "@/components/ui/input";
import * as Label from "@/components/ui/label";
import * as Select from "@/components/ui/select";

/**
 * How people pay you back, for wherever you are: PayID in Australia, FPS in Hong Kong, PayNow in
 * Singapore, Venmo in the US… (`@dibs/shared/pay-methods`). The region's usual ways come first;
 * every way is still there. Posts `pay_method` and `payid`, or calls `onChange` when controlled.
 */
export function PayField({
  region,
  id = "payid",
  hint,
  required,
  optional,
  value,
  onChange,
  initial,
}: {
  /** Two-letter region, from the request (x-vercel-ip-country). */
  region: string | null;
  id?: string;
  hint: string;
  required?: boolean;
  optional?: boolean;
  /** Controlled: the method and what's typed. */
  value?: { method: PayMethod; value: string };
  onChange?: (v: { method: PayMethod; value: string }) => void;
  /** Uncontrolled: what's already saved, to start from. */
  initial?: { method: PayMethod; value: string } | null;
}) {
  const methods = methodsFor(region);
  const [own, setOwn] = useState<{ method: PayMethod; value: string }>(initial ?? { method: defaultMethod(region), value: "" });
  const v = value ?? own;
  const set = (next: { method: PayMethod; value: string }) => (onChange ? onChange(next) : setOwn(next));
  const info = METHOD[v.method];

  return (
    <div className="flex flex-col gap-2">
      <Label.Root htmlFor={id}>How people pay you back{optional ? " (optional)" : ""}</Label.Root>
      <input type="hidden" name="pay_method" value={v.method} />
      <Select.Root value={v.method} onValueChange={(m) => set({ method: m as PayMethod, value: "" })}>
        <Select.Trigger aria-label="Payment method">
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {methods.map((m) => (
            <Select.Item key={m} value={m}>
              {METHOD[m].label}
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Root>
      <Input.Root>
        <Input.Wrapper>
          <Input.Icon as="i" className={info.link ? "ri-link" : "ri-bank-line"} aria-hidden="true" />
          <Input.Input
            id={id}
            name="payid"
            aria-label={info.field}
            placeholder={info.placeholder}
            maxLength={120}
            autoCapitalize="none"
            autoCorrect="off"
            required={required}
            value={v.value}
            onChange={(e) => set({ ...v, value: e.target.value })}
          />
        </Input.Wrapper>
      </Input.Root>
      <Hint.Root>{hint}</Hint.Root>
    </div>
  );
}
