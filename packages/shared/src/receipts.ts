// Receipt scanning (ARV-33): a receipt read into items, everyone taps what they had, and the
// bill splits by item. Pure, integer cents only, so it's tested. The split becomes an ordinary
// "amount" bill, so settling up works the same as any other bill.

import { seededPick } from "./bills";

/** Most items a receipt can have. */
export const MAX_RECEIPT_ITEMS = 60;
export const MAX_ITEM_NAME = 60;

export interface ReceiptItem {
  id: string;
  name: string;
  /** The line's total: price × quantity, in cents. */
  cents: number;
}

export interface ReceiptClaim {
  item_id: string;
  member_id: string;
}

export class ReceiptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReceiptError";
  }
}

export const itemsTotal = (items: readonly ReceiptItem[]) => items.reduce((n, i) => n + i.cents, 0);

/** Items nobody's tapped yet. */
export const unclaimed = (items: readonly ReceiptItem[], claims: readonly ReceiptClaim[]) => items.filter((i) => !claims.some((c) => c.item_id === i.id));

/**
 * What each person's share comes to. Every item is split evenly between the people who tapped it.
 * Whatever's on the receipt beyond the items (tax, surcharge, tip, or a discount if it's less)
 * is shared in proportion to what each person had. Leftover cents go to someone picked with the
 * seed, so it replays the same way. Always adds up to the total exactly.
 */
export function splitByItem(input: { items: readonly ReceiptItem[]; claims: readonly ReceiptClaim[]; totalCents: number; seed: string }): Map<string, number> {
  const { items, claims, totalCents, seed } = input;
  if (!Number.isInteger(totalCents) || totalCents <= 0) throw new ReceiptError("Pop in the receipt's total.");
  if (!items.length) throw new ReceiptError("Add the items first.");
  const left = unclaimed(items, claims);
  if (left.length) throw new ReceiptError(left.length === 1 ? `Nobody's tapped “${left[0]!.name}” yet.` : `${left.length} items haven't been tapped yet.`);
  const subtotal = itemsTotal(items);
  if (subtotal <= 0) throw new ReceiptError("The items add up to nothing. Check the prices.");

  // Each item, split between whoever had it.
  const had = new Map<string, number>();
  for (const item of items) {
    const who = [...new Set(claims.filter((c) => c.item_id === item.id).map((c) => c.member_id))].sort();
    const each = Math.floor(item.cents / who.length);
    for (const m of who) had.set(m, (had.get(m) ?? 0) + each);
    const rest = item.cents - each * who.length;
    if (rest) {
      const lucky = seededPick(who, `${seed}:item:${item.id}`);
      had.set(lucky, had.get(lucky)! + rest);
    }
  }

  // Scale to the receipt's total: tax, tip or a discount, shared by what each person had.
  if (totalCents === subtotal) return had;
  const people = [...had.keys()].sort();
  const exact = people.map((m) => ({ m, v: (had.get(m)! * totalCents) / subtotal }));
  const out = new Map(exact.map(({ m, v }) => [m, Math.floor(v)]));
  let rest = totalCents - [...out.values()].reduce((n, c) => n + c, 0);
  // Largest remainder first; a tie goes the seed's way.
  const order = [...exact].sort((a, b) => b.v - Math.floor(b.v) - (a.v - Math.floor(a.v)) || (seededPick([a.m, b.m].sort(), `${seed}:tie:${a.m}:${b.m}`) === a.m ? -1 : 1));
  for (let i = 0; rest > 0; i = (i + 1) % order.length, rest--) out.set(order[i]!.m, out.get(order[i]!.m)! + 1);
  return out;
}

/** What Dibby read off the photo, cleaned up: never trusted as is. */
export interface ReadReceipt {
  items: { name: string; cents: number }[];
  /** The total at the bottom, if it could see one. */
  totalCents: number | null;
}

const toCents = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[$,\s]/g, "")) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 100_000) return null;
  return Math.round(n * 100);
};

/**
 * Takes what the AI read (dollars, as numbers or strings) and keeps what makes sense: named items
 * with a price, at most 60, names trimmed. Quantities are folded into the line ("2 × Beer").
 */
export function cleanRead(raw: unknown): ReadReceipt {
  const r = (raw ?? {}) as { items?: unknown; total?: unknown };
  const items: ReadReceipt["items"] = [];
  for (const it of Array.isArray(r.items) ? r.items : []) {
    const o = (it ?? {}) as { name?: unknown; price?: unknown; quantity?: unknown };
    const name = String(o.name ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_ITEM_NAME);
    const cents = toCents(o.price);
    const qty = Number(o.quantity);
    if (!name || cents === null) continue;
    items.push({ name: Number.isInteger(qty) && qty > 1 ? `${qty} × ${name}`.slice(0, MAX_ITEM_NAME) : name, cents });
    if (items.length >= MAX_RECEIPT_ITEMS) break;
  }
  const total = toCents(r.total);
  return { items, totalCents: total && total > 0 ? total : null };
}
