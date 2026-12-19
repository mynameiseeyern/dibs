import { isKitFeature, isKitField } from "@dibs/shared/plan-kits";
import { apiError, apiJson, readBody } from "@/lib/api-auth";
import { forApp } from "@/lib/api-plan";
import { kitDetail } from "@/lib/plan-kit-view";
import { addBringItem, claimBringItem, removeBringItem, setKitFeature, setKitField, setPrivateNote } from "@/app/p/[slug]/kit-actions";

export const dynamic = "force-dynamic";

/**
 * The plan's kit for the app (P-ARV-7). GET: `PlanKitDetail`, for people on the plan only (the private
 * note only for people going). POST { action, … }: one change through the web's own kit actions
 * (app/p/[slug]/kit-actions.ts), so the rules and the chat note are the same wherever it's done.
 * Returns the fresh `PlanKitDetail`.
 */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const kit = await forApp(req, () => kitDetail(slug));
  return kit ? apiJson(kit) : apiError("Join the plan to see this.", 404);
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const b = await readBody(req);
  const out = await forApp(req, async () => {
    let res: { error?: string };
    switch (b.action) {
      case "feature":
        if (!isKitFeature(b.feature)) return { error: "That's not something you can switch." };
        res = await setKitFeature(slug, b.feature, b.on === true);
        break;
      case "private_note":
        res = await setPrivateNote(slug, str(b.value));
        break;
      case "field":
        if (!isKitField(b.field)) return { error: "That's not a field on this plan." };
        res = await setKitField(slug, b.field, str(b.value));
        break;
      case "add":
        res = await addBringItem(slug, str(b.label));
        break;
      case "remove":
        res = await removeBringItem(slug, str(b.id));
        break;
      case "claim":
        res = await claimBringItem(slug, str(b.id), b.claim !== false);
        break;
      default:
        return { error: "Nothing to change." };
    }
    if (res.error) return res;
    return { kit: await kitDetail(slug) };
  });
  if ("error" in out && out.error) return apiError(out.error, 400);
  if (!("kit" in out) || !out.kit) return apiError("Join the plan to see this.", 404);
  return apiJson(out.kit);
}
