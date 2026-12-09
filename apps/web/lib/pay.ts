import { cleanPay, decodePay, encodePay, METHOD, showPay } from "@dibs/shared/pay-methods";
import type { PayTo } from "@dibs/shared/bills-api";

/**
 * Pay details by region (PayID, FPS, PayNow, PayPal…), kept in the old `payid` fields:
 * a PayID as before, anything else "method:value" (`@dibs/shared/pay-methods`).
 */

/** From a form's `pay_method` and `payid`: what goes in the `payid` column, or null if nothing usable. */
export function payFromForm(method: unknown, value: unknown): string | null {
  const p = cleanPay(method ?? "payid", value);
  return p ? encodePay(p) : null;
}

/** What the people who owe see. `payid` stays the value to copy, so older apps still show something sensible. */
export function payTo(name: string, stored: string | null | undefined): PayTo | null {
  const p = decodePay(stored);
  if (!p) return null;
  const shown = showPay(p);
  return { name, payid: shown.value, method: p.method, label: shown.label, link: shown.link };
}

/** "Add your PayID…", or "That PayPal.Me name doesn't look right" when something was typed but isn't usable. */
export function missingPay(method: unknown, typed?: unknown): string {
  const label = typeof method === "string" && method in METHOD ? METHOD[method as keyof typeof METHOD].label : "PayID";
  return typeof typed === "string" && typed.trim() ? `That ${label} doesn't look right. Check it and try again.` : `Add your ${label} so people can pay you back.`;
}
