import { apiError, apiJson, readBody, text } from "@/lib/api-auth";
import { forApp, planDetail } from "@/lib/api-plan";
import { addTime, goWithTime, markFree, removeTime } from "@/app/p/[slug]/actions";

export const dynamic = "force-dynamic";

/**
 * "Which day works?" from the app, the web's actions as they are (ARV-21). → `PlanDetail`.
 *
 * - `{ action: "free", id }`: tick or untick a day you're free
 * - `{ action: "add", day: "2026-12-13" }`: a host puts a day up
 * - `{ action: "remove", id }`: a host takes a day off
 * - `{ action: "go", id, time?: "19:00" }`: a host goes with a day (a whole day needs a time unless the plan has one)
 *
 * Nothing about anyone's calendar comes here: the phone works out free/busy on its own.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = await readBody(req);
  const action = text(body.action, 10);
  const id = text(body.id, 64);
  return forApp(req, async () => {
    const res =
      action === "free" && id
        ? await markFree(slug, id)
        : action === "add"
          ? await addTime(slug, text(body.day, 10) ?? "")
          : action === "remove" && id
            ? await removeTime(slug, id)
            : action === "go" && id
              ? await goWithTime(slug, id, text(body.time, 5))
              : { error: "That's not something this can do." };
    if (res.error) return apiError(res.error, 403);
    const detail = await planDetail(slug);
    return detail ? apiJson(detail) : apiError("This plan doesn't exist any more.", 404);
  });
}
