import { revalidatePath } from "next/cache";
import { extraOn } from "@dibs/shared/plans";
import { personKey } from "@dibs/shared/moderation";
import { BANNED_NOTE, isBanned } from "@/lib/moderation";
import { readReceipt } from "@/lib/receipt-reader";
import { receipts } from "@/lib/receipts";
import { report } from "@/lib/report";
import { store } from "@/lib/store";
import { loadPlan } from "@/lib/viewer";

// Reading the photo can take a while.
export const maxDuration = 60;

/** Phones shrink and re-encode before sending, so a real receipt is well under this. */
const MAX_BYTES = 4 * 1024 * 1024;
const err = (status: number, error: string) => Response.json({ error }, { status });
const clean = (v: FormDataEntryValue | null | undefined, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * Scan a receipt (ARV-33): the payer sends a photo (a JPEG the phone has already shrunk, which
 * drops GPS), and with their OK to the AI, Dibby reads it into items. If it can't, the receipt's
 * still made and the payer types the items in. People who came only, like adding any bill.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const view = await loadPlan(slug);
  if (!view?.me?.attended) return err(403, "Only people who came can add bills.");
  const { plan, me } = view;
  if (plan.status !== "wrapped" || !extraOn(plan, "bills")) return err(403, "Bills are switched off for this plan.");
  if (await isBanned(personKey(me), plan.id)) return err(403, BANNED_NOTE);

  const form = await req.formData().catch(() => null);
  const title = clean(form?.get("title"), 80) || "Receipt";
  const profile = me.user_id ? await store.getProfile(me.user_id) : null;
  const payid = clean(form?.get("payid"), 100) || null;
  if (!profile?.payid && !payid) return err(400, "Add your PayID so people can pay you back.");
  const file = form?.get("photo");
  if (!(file instanceof Blob) || file.size === 0) return err(400, "No photo came through. Try again.");
  if (file.size > MAX_BYTES) return err(413, "That photo's too big. Try again.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  // JPEG only: starts FF D8 FF.
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return err(415, "That doesn't look like a photo.");
  const aiOk = form?.get("ai_consent") === "1";

  try {
    const r = await receipts.create({ plan_id: plan.id, payer_member_id: me.id, title, payid: profile?.payid ? null : payid, payid_name: profile?.payid ? null : me.display_name });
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
