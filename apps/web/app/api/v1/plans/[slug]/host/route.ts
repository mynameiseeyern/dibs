import { apiError, apiJson, readBody } from "@/lib/api-auth";
import { forApp, planDetail } from "@/lib/api-plan";
import { setHost } from "@/app/p/[slug]/manage/actions";

export const dynamic = "force-dynamic";

/**
 * `POST { member_id, to: "cohost" | "guest" | "organiser", leaving? }`: the web's `setHost`. The
 * organiser makes someone a co-host, takes it back, or hands the plan over. `leaving` (handing over
 * only): you can't make it, so you're down as can't go instead of staying on as a co-host. → `PlanDetail`.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { member_id: id, to, leaving } = await readBody(req);
  if (typeof id !== "string" || (to !== "cohost" && to !== "guest" && to !== "organiser")) return apiError("Pick someone, and what they should be.", 400);
  return forApp(req, async () => {
    const res = await setHost(slug, id, to, to === "organiser" && leaving === true);
    if (res.error) return apiError(res.error, 400);
    const detail = await planDetail(slug);
    return detail ? apiJson(detail) : apiError("This plan doesn't exist any more.", 404);
  });
}
