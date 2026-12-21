import { apiError, apiJson, readBody } from "@/lib/api-auth";
import { forApp, planDetail } from "@/lib/api-plan";
import { act } from "@/lib/ask-dibby";

export const dynamic = "force-dynamic";

/**
 * `POST { action: "add_spots", place_ids } | { action: "lock" | "vote", option_id } | { action: "day", day_source, day_ref } | { action: "nudge" }`: take the
 * answer's action. The only time Ask Dibby changes the plan; it logs one line in the chat. → `PlanDetail`.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = await readBody(req);
  return forApp(req, async () => {
    const out = await act(slug, { ...body, action: body.action });
    if ("error" in out) return apiError(out.error, out.status);
    const detail = await planDetail(slug);
    return detail ? apiJson(detail) : apiError("This plan doesn't exist any more.", 404);
  });
}
