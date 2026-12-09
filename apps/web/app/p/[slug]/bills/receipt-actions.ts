"use server";

import { planCurrency } from "@dibs/shared/currencies";
import { revalidatePath } from "next/cache";
import { extraOn } from "@dibs/shared/plans";
import { MAX_ITEM_NAME, MAX_RECEIPT_ITEMS, ReceiptError, splitByItem } from "@dibs/shared/receipts";
import { receipts } from "@/lib/receipts";
import { store } from "@/lib/store";
import { loadPlan } from "@/lib/viewer";

/**
 * Receipts (ARV-33). Everyone who came taps the items they had; the payer fixes the items and the
 * total, then "Split it" turns it into an ordinary amount bill. Nothing here moves money.
 */

type Result = { error?: string };
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const refresh = (slug: string) => revalidatePath(`/p/${slug}/bills`);

/** "$24.50", "24.5", "1,204" → cents. */
function toCents(raw: unknown): number | null {
  const n = String(raw ?? "").replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(n)) return null;
  const [d, c = ""] = n.split(".");
  const cents = Number(d) * 100 + Number(c.padEnd(2, "0"));
  return cents <= 1_000_000 ? cents : null;
}

/** The plan and receipt, if this person came and it's still open. `payer`: only the payer may. */
async function open(slug: string, id: string, payer = false) {
  const view = await loadPlan(slug);
  if (!view?.me?.attended || view.plan.status !== "wrapped" || !extraOn(view.plan, "bills")) return { error: "Only people who came can do that." } as const;
  const r = await receipts.get(view.plan.id, id);
  if (!r) return { error: "That receipt's gone." } as const;
  if (r.bill_id) return { error: "That one's already been split." } as const;
  if (payer && r.payer_member_id !== view.me.id) return { error: "Only whoever paid can change the receipt." } as const;
  return { view, r, me: view.me } as const;
}

/** Tap an item you had, or untap it. */
export async function tapItem(slug: string, id: string, itemId: string): Promise<Result> {
  const o = await open(slug, id);
  if ("error" in o) return { error: o.error };
  await receipts.toggleClaim(o.r.id, itemId, o.me.id);
  refresh(slug);
  return {};
}

export async function addItem(slug: string, id: string, form: FormData): Promise<Result> {
  const o = await open(slug, id, true);
  if ("error" in o) return { error: o.error };
  const name = clean(form.get("name"), MAX_ITEM_NAME);
  const cents = toCents(form.get("price"));
  if (!name) return { error: "What was it?" };
  if (cents === null) return { error: "Pop in the price, like 24.50." };
  if (o.r.items.length >= MAX_RECEIPT_ITEMS) return { error: `${MAX_RECEIPT_ITEMS} items is the most.` };
  await receipts.addItem(o.r.id, { name, cents });
  refresh(slug);
  return {};
}

export async function editItem(slug: string, id: string, itemId: string, form: FormData): Promise<Result> {
  const o = await open(slug, id, true);
  if ("error" in o) return { error: o.error };
  const name = clean(form.get("name"), MAX_ITEM_NAME);
  const cents = toCents(form.get("price"));
  if (!name || cents === null) return { error: "It needs a name and a price, like 24.50." };
  await receipts.updateItem(o.r.id, itemId, { name, cents });
  refresh(slug);
  return {};
}

export async function removeItem(slug: string, id: string, itemId: string): Promise<Result> {
  const o = await open(slug, id, true);
  if ("error" in o) return { error: o.error };
  await receipts.removeItem(o.r.id, itemId);
  refresh(slug);
  return {};
}

/** The total at the bottom of the receipt, with tax and tip. */
export async function setTotal(slug: string, id: string, form: FormData): Promise<Result> {
  const o = await open(slug, id, true);
  if ("error" in o) return { error: o.error };
  const cents = toCents(form.get("total"));
  if (!cents) return { error: "Pop in the total, like 186.00." };
  await receipts.update(o.r.id, { total_cents: cents });
  refresh(slug);
  return {};
}

/** Throw it away (only while it's open). */
export async function discardReceipt(slug: string, id: string): Promise<Result> {
  const o = await open(slug, id, true);
  if ("error" in o) return { error: o.error };
  await receipts.remove(o.r.id);
  refresh(slug);
  return {};
}

/**
 * Split it: every item's tapped and there's a total, so each person's share is worked out
 * (splitByItem) and it becomes an ordinary amount bill. The payer's own share is square.
 */
export async function splitReceipt(slug: string, id: string): Promise<Result> {
  const o = await open(slug, id, true);
  if ("error" in o) return { error: o.error };
  const { r, view, me } = o;
  if (!r.total_cents) return { error: "Pop in the receipt's total first." };
  let split: Map<string, number>;
  try {
    split = splitByItem({ items: r.items, claims: r.claims, totalCents: r.total_cents, seed: r.seed });
  } catch (e) {
    if (e instanceof ReceiptError) return { error: e.message };
    throw e;
  }
  // Only people who came can be on a bill.
  const came = new Set(view.members.filter((m) => m.attended).map((m) => m.id));
  const gone = [...split.keys()].filter((m) => !came.has(m));
  if (gone.length) return { error: "Someone who tapped isn't ticked as coming any more. Untap their items or tick them back in." };

  const bill = await store.createBill(
    {
      plan_id: view.plan.id,
      payer_member_id: me.id,
      title: r.title,
      total_cents: r.total_cents,
      currency: planCurrency(await store.listBills(view.plan.id)) ?? r.currency ?? "AUD",
      split_mode: "amount",
      seed: r.seed,
      payid: r.payid,
      payid_name: r.payid_name,
    },
    [...split.entries()].filter(([, c]) => c > 0).map(([member_id, amount_cents]) => ({ member_id, amount_cents, status: member_id === me.id ? "confirmed" : "owed" }))
  );
  await receipts.update(r.id, { bill_id: bill.id });
  refresh(slug);
  return {};
}
