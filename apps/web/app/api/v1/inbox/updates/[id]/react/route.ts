import type { ReactResponse } from "@dibs/shared/community";
import { apiError, apiJson, apiOrganiser, readBody } from "@/lib/api-auth";
import { CommunityError, react } from "@/lib/community";

export const dynamic = "force-dynamic";

/** `POST { emoji }`: your reaction on an update (one of REACTIONS), or `{ emoji: null }` to take it off. Accounts only. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in to react.", 401);
  const { id } = await params;
  try {
    const { emoji = null } = await readBody(req);
    const body: ReactResponse = { reactions: await react(me.id, id, emoji) };
    return apiJson(body);
  } catch (e) {
    if (e instanceof CommunityError) return apiError(e.message, e.status);
    console.error("[api inbox] react", id, e);
    return apiError("Couldn't save that. Try again in a sec.", 500);
  }
}
