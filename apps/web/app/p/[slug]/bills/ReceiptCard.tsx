"use client";

import { useOptimistic, useState, useTransition } from "react";
import { formatAud } from "@dibs/shared/bills";
import * as Badge from "@/components/ui/badge";
import * as Button from "@/components/ui/button";
import * as LinkButton from "@/components/ui/link-button";
import { MonogramStack } from "@/components/Monogram";
import type { MonogramColour } from "@dibs/shared/types";
import { toast } from "@/components/ui/toast";
import { send } from "@/lib/send";
import "./receipt.css";

type Result = { error?: string };
type Person = { id: string; display_name: string; colour: MonogramColour };
export type ReceiptRow = {
  id: string;
  name: string;
  cents: number;
  /** How many tapped it. */
  count: number;
  mine: boolean;
  /** Who tapped it: only the payer gets this (balances are private). */
  who?: Person[];
};

/**
 * An open receipt on the bills page (ARV-33). Everyone who came taps what they had; an item more
 * than one person taps is split between them. People see how many tapped each item and their own
 * share, never anyone else's. The payer fixes items and the total, then splits it into a bill.
 */
export function ReceiptCard({
  id,
  title,
  payerName,
  isPayer,
  photoUrl,
  rows,
  totalCents,
  currency = "AUD",
  readOk,
  actions,
}: {
  id: string;
  title: string;
  payerName: string;
  isPayer: boolean;
  photoUrl: string | null;
  rows: ReceiptRow[];
  totalCents: number | null;
  /** The receipt's currency (the plan's). */
  currency?: string;
  readOk: boolean;
  actions: {
    tap: (itemId: string) => Promise<Result>;
    add?: (form: FormData) => Promise<Result>;
    edit?: (itemId: string, form: FormData) => Promise<Result>;
    remove?: (itemId: string) => Promise<Result>;
    total?: (form: FormData) => Promise<Result>;
    split?: () => Promise<Result>;
    discard?: () => Promise<Result>;
  };
}) {
  const [shown, toggle] = useOptimistic(rows, (state, itemId: string) =>
    state.map((r) => (r.id !== itemId ? r : { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) }))
  );
  const [, startTap] = useTransition();
  const [busy, startBusy] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);

  const subtotal = shown.reduce((n, r) => n + r.cents, 0);
  const left = shown.filter((r) => r.count === 0);
  const mineSoFar = shown.reduce((n, r) => (r.mine ? n + r.cents / Math.max(1, r.count) : n), 0);
  const scaled = totalCents && subtotal ? (mineSoFar * totalCents) / subtotal : mineSoFar;
  const extra = totalCents !== null ? totalCents - subtotal : null;

  const run = (fn: () => Promise<Result>, ok?: string, done?: () => void) =>
    startBusy(async () => {
      const res = await fn();
      if (res.error) return void toast.error(res.error);
      done?.();
      if (ok) toast.success(ok);
    });

  return (
    <section className="db-card section receipt" id={`receipt-${id}`} aria-labelledby={`receipt-${id}-h`}>
      <div className="receipt__head">
        <div>
          <span className="db-plan__eyebrow">{isPayer ? "You paid" : `${payerName} paid`} · receipt</span>
          <h2 id={`receipt-${id}-h`} className="title-h4">
            {title}
          </h2>
        </div>
        {photoUrl && (
          <a href={photoUrl} target="_blank" rel="noreferrer" className="receipt__photo" aria-label="See the receipt">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl} alt="" />
          </a>
        )}
      </div>

      <p className="paragraph-sm muted">
        {shown.length === 0
          ? isPayer
            ? readOk
              ? "Nothing on it yet. Add the items below."
              : "Dibby couldn't read this one. Add the items below, then everyone taps what they had."
            : `Waiting on ${payerName} to add the items.`
          : left.length
            ? `Tap what you had. Shared something? Everyone who had it taps it. ${left.length} still to tap.`
            : "Everything's tapped."}
      </p>

      {shown.length > 0 && (
        <ul className="receipt__items">
          {shown.map((r) => (
            <li key={r.id} className="receipt__item" data-mine={r.mine || undefined}>
              <button
                type="button"
                className="receipt__tap"
                aria-pressed={r.mine}
                aria-label={`${r.name}, ${formatAud(r.cents, currency)}${r.mine ? ", you had this" : ""}${r.count ? `, ${r.count} had it` : ", nobody yet"}`}
                onClick={() =>
                  startTap(async () => {
                    toggle(r.id);
                    const res = await send(() => actions.tap(r.id), { retry: false, what: "that" });
                    if (res?.error) toast.error(res.error);
                  })
                }
              >
                <i className={`${r.mine ? "ri-checkbox-circle-fill" : "ri-checkbox-blank-circle-line"} db-icon receipt__check`} aria-hidden="true" />
                <span className="receipt__name">
                  <span className="label-md">{r.name}</span>
                  <span className="paragraph-xs muted">
                    {r.count === 0 ? "Nobody yet" : r.count === 1 ? (r.mine ? "Just you" : "1 person") : `Split ${r.count} ways${r.mine ? ", you're in" : ""}`}
                  </span>
                </span>
                {r.who && r.who.length > 0 && <MonogramStack people={r.who} max={3} />}
                <span className="label-md money">{formatAud(r.cents, currency)}</span>
              </button>
              {isPayer && actions.edit && (
                <Button.Root type="button" variant="neutral" mode="ghost" size="small" iconOnly aria-label={`Change ${r.name}`} onClick={() => setEditing(editing === r.id ? null : r.id)}>
                  <i className="ri-pencil-line db-icon" aria-hidden="true" />
                </Button.Root>
              )}
              {isPayer && editing === r.id && (
                <form
                  className="receipt__edit"
                  action={(f) => run(() => actions.edit!(r.id, f), undefined, () => setEditing(null))}
                >
                  <input name="name" className="receipt__input" defaultValue={r.name} maxLength={60} aria-label="Item" required />
                  <input name="price" className="receipt__input receipt__input--money money" defaultValue={(r.cents / 100).toFixed(2)} inputMode="decimal" aria-label="Price" required />
                  <Button.Root type="submit" size="small" disabled={busy}>
                    Save
                  </Button.Root>
                  <Button.Root type="button" size="small" variant="error" mode="ghost" disabled={busy} onClick={() => run(() => actions.remove!(r.id), undefined, () => setEditing(null))}>
                    Remove
                  </Button.Root>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {isPayer && actions.add && (
        <form className="receipt__edit" action={(f) => run(() => actions.add!(f))}>
          <input name="name" className="receipt__input" placeholder="Add an item" maxLength={60} aria-label="New item" required />
          <input name="price" className="receipt__input receipt__input--money money" placeholder="0.00" inputMode="decimal" aria-label="Its price" required />
          <Button.Root type="submit" size="small" variant="neutral" mode="lighter" disabled={busy}>
            Add
          </Button.Root>
        </form>
      )}

      <div className="receipt__sums">
        <div className="receipt__sum">
          <span className="paragraph-sm muted">Items</span>
          <span className="label-sm money">{formatAud(subtotal, currency)}</span>
        </div>
        {extra !== null && extra !== 0 && (
          <div className="receipt__sum">
            <span className="paragraph-sm muted">{extra > 0 ? "Tax, surcharge and tip, shared by what you had" : "Discount, shared by what you had"}</span>
            <span className="label-sm money">{formatAud(Math.abs(extra), currency)}</span>
          </div>
        )}
        {isPayer && actions.total ? (
          <form className="receipt__sum" action={(f) => run(() => actions.total!(f), "Total saved")}>
            <label className="paragraph-sm" htmlFor={`total-${id}`}>
              Total on the receipt
            </label>
            <span className="receipt__edit receipt__edit--tight">
              <input id={`total-${id}`} name="total" className="receipt__input receipt__input--money money" defaultValue={totalCents ? (totalCents / 100).toFixed(2) : ""} placeholder="0.00" inputMode="decimal" required />
              <Button.Root type="submit" size="small" variant="neutral" mode="ghost" disabled={busy}>
                Save
              </Button.Root>
            </span>
          </form>
        ) : (
          <div className="receipt__sum">
            <span className="paragraph-sm">Total</span>
            <span className="label-md money">{totalCents ? formatAud(totalCents, currency) : "–"}</span>
          </div>
        )}
      </div>

      {mineSoFar > 0 && (
        <Badge.Root color="primary" variant="lighter" className="self-start">
          You&rsquo;re at {formatAud(Math.round(scaled), currency)} so far
        </Badge.Root>
      )}

      {isPayer && actions.split && (
        <div className="flex flex-col gap-2">
          <Button.Root
            type="button"
            block
            disabled={busy || shown.length === 0 || left.length > 0 || !totalCents}
            onClick={() => run(actions.split!, "Split. Everyone can see what they owe now.")}
          >
            <i className="ri-scissors-cut-line db-icon" aria-hidden="true" />
            {left.length ? (left.length === 1 ? "Split it once the last item's tapped" : `Split it once ${left.length} more are tapped`) : !totalCents ? "Add the total to split it" : "Split it"}
          </Button.Root>
          <LinkButton.Root type="button" variant="gray" size="small" className="self-start" disabled={busy} onClick={() => confirm("Throw this receipt away?") && run(actions.discard!)}>
            Throw it away
          </LinkButton.Root>
        </div>
      )}
    </section>
  );
}
