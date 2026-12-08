import type { FeedbackThread } from "@dibs/shared/inbox";
import { apiError, apiJson, apiOrganiser, readBody } from "@/lib/api-auth";
import { InboxError, loadThread, sendMessage } from "@/lib/inbox-ops";

export const dynamic = "force-dynamic";

/** One of your feedback threads, with its messages. Opening it marks it read. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in again.", 401);
  const { id } = await params;
  try {
    const body: FeedbackThread = await loadThread(me.id, id);
    return apiJson(body);
  } catch (e) {
    if (e instanceof InboxError) return apiError(e.message, e.status);
    console.error("[api inbox] thread", id, e);
    return apiError("Couldn't load that. Try again in a sec.", 500);
  }
}

/** `POST { body, context? }`: a message in your thread. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in again.", 401);
  const { id } = await params;
  try {
    const body: FeedbackThread = await sendMessage(me.id, id, await readBody(req));
    return apiJson(body, 201);
  } catch (e) {
    if (e instanceof InboxError) return apiError(e.message, e.status);
    console.error("[api inbox] message", id, e);
    return apiError("Couldn't send that. Try again in a sec.", 500);
  }
}
