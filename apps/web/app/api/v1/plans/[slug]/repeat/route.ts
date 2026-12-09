import { isRepeatEvery, isRepeatMode, repeatLabel, type RepeatState } from "@dibs/shared/repeats";
import { apiError, apiJson, apiOrganiser, readBody } from "@/lib/api-auth";
import { forApp } from "@/lib/api-plan";
import { crews } from "@/lib/crews";
import { cantRepeat, repeats, RepeatError, setRepeat } from "@/lib/repeats";
import { loadPlan } from "@/lib/viewer";

export const dynamic = "force-dynamic";

async function state(slug: string, userId: string): Promise<RepeatState | null> {
  const view = await loadPlan(slug);
  if (!view) return null;
  const r = await repeats.forPlan(view.plan.id);
  const live = r?.active ? r : null;
  const reason = await cantRepeat(view.plan, userId);
  const crew = !!(await crews.planCrew(view.plan)).crewId;
  return { crew, can: !reason, reason, mode: live?.mode ?? null, every: r?.every ?? "week", label: live ? repeatLabel(live.mode, live.every) : null };
}

/** `GET`: whether this crew plan repeats, and whether you can change that (ARV-99). → `RepeatState`. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in again.", 401);
  const { slug } = await params;
  return forApp(req, async () => {
    const s = await state(slug, me.id);
    return s ? apiJson(s) : apiError("This plan doesn't exist any more.", 404);
  });
}

/** `POST { mode: "same" | "vote" | null, every }`: the organiser turns repeating on, changes it, or stops it. → `RepeatState`. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in again.", 401);
  const { slug } = await params;
  const body = await readBody(req);
  const mode = body.mode === null ? null : isRepeatMode(body.mode) ? body.mode : undefined;
  const every = isRepeatEvery(body.every) ? body.every : "week";
  if (mode === undefined) return apiError("Pick how it repeats.", 400);
  return forApp(req, async () => {
    const view = await loadPlan(slug);
    if (!view) return apiError("This plan doesn't exist any more.", 404);
    if (view.plan.organiser_id !== me.id) return apiError("Only the organiser can change that.", 403);
    try {
      await setRepeat(view.plan, me.id, mode, every);
    } catch (e) {
      if (e instanceof RepeatError) return apiError(e.message, 400);
      throw e;
    }
    return apiJson(await state(slug, me.id));
  });
}
