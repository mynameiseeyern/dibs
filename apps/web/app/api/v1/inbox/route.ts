import type { FeedbackThread, InboxResponse } from "@dibs/shared/inbox";
import { apiError, apiJson, apiOrganiser, readBody } from "@/lib/api-auth";
import { InboxError, loadInbox, sendFeedback } from "@/lib/inbox-ops";

export const dynamic = "force-dynamic";

/** Your inbox: updates from the team, and your feedback threads with their statuses. Accounts only. */
export async function GET(req: Request) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in to see your inbox.", 401);
  try {
    const body: InboxResponse = await loadInbox(me.id);
    return apiJson(body);
  } catch (e) {
    console.error("[api inbox] load", me.id, e);
    return apiError("Couldn't load your inbox. Try again in a sec.", 500);
  }
}

/** `POST { kind, body, context?, reply_to_update? }`: new feedback, as its own thread. */
export async function POST(req: Request) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in to send feedback.", 401);
  try {
    const body: FeedbackThread = await sendFeedback(me.id, await readBody(req));
    return apiJson(body, 201);
  } catch (e) {
    if (e instanceof InboxError) return apiError(e.message, e.status);
    console.error("[api inbox] send", me.id, e);
    return apiError("Couldn't send that. Try again in a sec.", 500);
  }
}
