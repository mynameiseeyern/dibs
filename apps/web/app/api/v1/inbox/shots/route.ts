import { apiError, apiJson, apiOrganiser } from "@/lib/api-auth";
import { InboxError, ownShot, saveShot } from "@/lib/inbox-ops";

export const dynamic = "force-dynamic";

/** `POST` multipart `photo`: one screenshot, before sending the message it goes with. → `{ path }`. */
export async function POST(req: Request) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in to send feedback.", 401);
  try {
    const form = await req.formData().catch(() => null);
    const path = await saveShot(me.id, form?.get("photo"));
    return apiJson({ path }, 201);
  } catch (e) {
    if (e instanceof InboxError) return apiError(e.message, e.status);
    console.error("[api inbox] shot", me.id, e);
    return apiError("Couldn't save that screenshot. Try again.", 500);
  }
}

/** `GET ?path=`: one of your own screenshots. Anyone else's is a 404, the same as a missing one. */
export async function GET(req: Request) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in again.", 401);
  const shot = await ownShot(me.id, new URL(req.url).searchParams.get("path") ?? "");
  if (!shot) return apiError("Couldn't find that.", 404);
  return new Response(shot.bytes as BodyInit, { headers: { "Content-Type": shot.type, "Cache-Control": "private, max-age=3600" } });
}
