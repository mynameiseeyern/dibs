import type { VoteResponse } from "@dibs/shared/community";
import { apiError, apiJson, apiOrganiser, readBody } from "@/lib/api-auth";
import { CommunityError, vote } from "@/lib/community";

export const dynamic = "force-dynamic";

/** `POST { on: true }` upvotes a feature request that's up for votes; `{ on: false }` takes it back. Accounts only. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in to vote.", 401);
  const { id } = await params;
  try {
    const { on } = await readBody(req);
    const body: VoteResponse = { request: await vote(me.id, id, on) };
    return apiJson(body);
  } catch (e) {
    if (e instanceof CommunityError) return apiError(e.message, e.status);
    console.error("[api inbox] vote", id, e);
    return apiError("Couldn't save that. Try again in a sec.", 500);
  }
}
