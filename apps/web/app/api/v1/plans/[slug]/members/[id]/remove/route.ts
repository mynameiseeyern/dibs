import { apiError, apiJson } from "@/lib/api-auth";
import { forApp, planDetail } from "@/lib/api-plan";
import { removeMember } from "@/app/p/[slug]/manage/actions";

export const dynamic = "force-dynamic";

/** `POST`: the organiser takes someone off the plan (not a ban), the web's `removeMember`. → `PlanDetail`. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return forApp(req, async () => {
    const res = await removeMember(slug, id);
    if (res.error) return apiError(res.error, 400);
    const detail = await planDetail(slug);
    return detail ? apiJson(detail) : apiError("This plan doesn't exist any more.", 404);
  });
}
