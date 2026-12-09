import "server-only";
import { revalidatePath } from "next/cache";
import { extraOn } from "@dibs/shared/plans";
import { personKey } from "@dibs/shared/moderation";
import { BANNED_NOTE, isBanned } from "./moderation";
import { readReceipt } from "./receipt-reader";
import { missingPay, payFromForm } from "./pay";
import { receipts } from "./receipts";
import { DEFAULT_CURRENCY, isCurrency, planCurrency } from "@dibs/shared/currencies";
import { report } from "./report";
import { store } from "./store";
import { loadPlan } from "./viewer";

/**
 * Receipt upload and photo (ARV-33), shared by the web's routes (app/p/[slug]/bills/receipt) and
 * the app's (app/api/v1/plans/[slug]/bills/receipt), which run them as the app's person (forApp).
 */

/** Phones shrink and re-encode before sending, so a real receipt is well under this. */
const MAX_BYTES = 4 * 1024 * 1024;
const err = (status: number, error: string) => Response.json({ error }, { status });
const clean = (v: FormDataEntryValue | null | undefined, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * Scan a receipt: the payer sends a photo (a JPEG the phone has already shrunk, which drops GPS),
 * and with their OK to the AI, Dibby reads it into items. If it can't, the receipt's still made
 * and the payer types the items in. People who came only, like adding any bill.
 */
export async function uploadReceipt(slug: string, form: FormData | null): Promise<Response> {
  const view = await loadPlan(slug);
  if (!view?.me?.attended) return err(403, "Only people who came can add bills.");
  const { plan, me } = view;
  if (plan.status !== "wrapped" || !extraOn(plan, "bills")) return err(403, "Bills are switched off for this plan.");
  if (await isBanned(personKey(me), plan.id)) return err(403, BANNED_NOTE);

  const title = clean(form?.get("title"), 80) || "Receipt";
  const profile = me.user_id ? await store.getProfile(me.user_id) : null;
  const payid = payFromForm(form?.get("pay_method"), form?.get("payid"));
  if (!profile?.payid && !payid) return err(400, missingPay(form?.get("pay_method"), form?.get("payid")));
  const file = form?.get("photo");
  if (!(file instanceof Blob) || file.size === 0) return err(400, "No photo came through. Try again.");
  if (file.size > MAX_BYTES) return err(413, "That photo's too big. Try again.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  // JPEG only: starts FF D8 FF.
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return err(415, "That doesn't look like a photo.");
  const aiOk = form?.get("ai_consent") === "1";

  try {
    // One currency per plan: the bills' if there are any, else what they picked (ARV bills in other currencies).
    const picked = form?.get("currency");
    const currency = planCurrency(await store.listBills(plan.id)) ?? (isCurrency(picked) ? picked : DEFAULT_CURRENCY);
    const r = await receipts.create({ plan_id: plan.id, payer_member_id: me.id, title, payid: profile?.payid ? null : payid, payid_name: profile?.payid ? null : me.display_name, ...(currency !== DEFAULT_CURRENCY ? { currency } : {}) });
    const path = await receipts.savePhoto(plan.id, r.id, bytes);
    const read = aiOk ? await readReceipt(bytes) : null;
    if (read) await receipts.setItems(r.id, read.items);
    await receipts.update(r.id, { photo_path: path, read_ok: Boolean(read), total_cents: read?.totalCents ?? null });
    revalidatePath(`/p/${slug}/bills`);
    return Response.json({ id: r.id, read: Boolean(read) });
  } catch (e) {
    report("receipt upload", e);
    return err(500, "Couldn't save that one. Try again.");
  }
}

/**
 * A receipt's photo. While people are still tapping items, everyone who came can see it. Once
 * it's a bill, only the payer and people with a share on that bill can.
 */
export async function receiptPhoto(slug: string, id: string): Promise<Response> {
  const nope = () => new Response("Not found", { status: 404 });
  const view = await loadPlan(slug);
  if (!view?.me?.attended) return nope();
  const r = await receipts.get(view.plan.id, id);
  if (!r?.photo_path) return nope();
  if (r.bill_id && r.payer_member_id !== view.me.id) {
    const shares = await store.listShares(view.plan.id);
    if (!shares.some((s) => s.bill_id === r.bill_id && s.member_id === view.me!.id)) return nope();
  }
  const bytes = await receipts.photo(r.photo_path);
  if (!bytes) return nope();
  return new Response(Buffer.from(bytes), { headers: { "content-type": "image/jpeg", "cache-control": "private, no-store", "x-robots-tag": "noindex" } });
}
