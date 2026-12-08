import { apiError, apiJson, apiOrganiser } from "@/lib/api-auth";
import { markUpdatesRead } from "@/lib/inbox-ops";

export const dynamic = "force-dynamic";

/** Marks Updates read (the dot on the pinned row). Threads are read by opening them. */
export async function POST(req: Request) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in again.", 401);
  try {
    await markUpdatesRead(me.id);
    return apiJson({ ok: true });
  } catch (e) {
    console.error("[api inbox] read", me.id, e);
    return apiError("Couldn't save that. Try again in a sec.", 500);
  }
}
