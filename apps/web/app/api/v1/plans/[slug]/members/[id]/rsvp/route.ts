import { apiError, apiJson, readBody } from "@/lib/api-auth";
import { forApp, planDetail } from "@/lib/api-plan";
import { setMemberRsvp } from "@/app/p/[slug]/manage/actions";

export const dynamic = "force-dynamic";

/** `POST { rsvp: "in" | "maybe" | "out" }`: the organiser answers for someone, the web's `setMemberRsvp`. → `PlanDetail`. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { rsvp } = await readBody(req);
  if (rsvp !== "in" && rsvp !== "maybe" && rsvp !== "out") return apiError("Pick going, maybe or can't go.", 400);
  return forApp(req, async () => {
    const res = await setMemberRsvp(slug, id, rsvp);
    if (res.error) return apiError(res.error, 400);
    const detail = await planDetail(slug);
    return detail ? apiJson(detail) : apiError("This plan doesn't exist any more.", 404);
  });
}
