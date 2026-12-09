import { receipts } from "@/lib/receipts";
import { store } from "@/lib/store";
import { loadPlan } from "@/lib/viewer";

/**
 * A receipt's photo (ARV-33). While people are still tapping items, everyone who came can see it.
 * Once it's a bill, only the payer and people with a share on that bill can.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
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
