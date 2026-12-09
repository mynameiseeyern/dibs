import { isPlanType, TYPE_LABEL, type PlanTypeState } from "@dibs/shared/plan-types";
import { apiError, apiJson, readBody } from "@/lib/api-auth";
import { forApp } from "@/lib/api-plan";
import { planType, setPlanType } from "@/lib/plan-types";
import { loadPlan } from "@/lib/viewer";

export const dynamic = "force-dynamic";

async function state(slug: string): Promise<PlanTypeState | null> {
  const view = await loadPlan(slug);
  if (!view) return null;
  const type = await planType(view.plan.id);
  const open = view.plan.status === "voting" || view.plan.status === "locked";
  return { type, label: TYPE_LABEL[type], can: view.isHost && open };
}

/** `GET`: the plan's type (ARV-45). → `PlanTypeState`. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return forApp(req, async () => {
    const s = await state(slug);
    return s ? apiJson(s) : apiError("This plan doesn't exist any more.", 404);
  });
}

/** `POST { type }`: hosts switch the type, which resets spots and plus-ones to its defaults. → `PlanTypeState`. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = await readBody(req);
  if (!isPlanType(body.type)) return apiError("Pick who it's for.", 400);
  const type = body.type;
  return forApp(req, async () => {
    const view = await loadPlan(slug);
    if (!view) return apiError("This plan doesn't exist any more.", 404);
    if (!view.isHost) return apiError("Only hosts can change that.", 403);
    if (view.plan.status !== "voting" && view.plan.status !== "locked") return apiError("It's finished, so there's nothing to change.", 400);
    await setPlanType(view.plan, type);
    return apiJson(await state(slug));
  });
}
