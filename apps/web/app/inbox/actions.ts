"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentOrganiser } from "@/lib/auth";
import { InboxError, sendFeedback, sendMessage } from "@/lib/inbox-ops";

export type FormResult = { error?: string; ok?: number };

/** Screenshot paths the form uploaded first (via /inbox/shot). The server keeps only your own. */
function photosFrom(form: FormData): string[] {
  try {
    const v = JSON.parse(String(form.get("photos") ?? "[]"));
    return Array.isArray(v)
      ? v.filter((p): p is string => typeof p === "string")
      : [];
  } catch {
    return [];
  }
}

const web = (screen: string) => ({ platform: "web" as const, screen });

/** New feedback from /inbox/new: its own thread, then straight to it. */
export async function newFeedback(
  _prev: FormResult,
  form: FormData,
): Promise<FormResult> {
  const me = await currentOrganiser();
  if (!me) redirect("/login?next=/inbox/new");
  let id: string;
  try {
    const res = await sendFeedback(me.id, {
      kind: form.get("kind"),
      body: form.get("body"),
      photos: photosFrom(form),
      reply_to_update: form.get("reply_to_update") || undefined,
      context: web(String(form.get("from") || "new feedback")),
    });
    id = res.thread.id;
  } catch (e) {
    if (e instanceof InboxError) return { error: e.message };
    throw e;
  }
  redirect(`/inbox/${id}`);
}

/** A reply in your own thread. `ok` changes each time so the form knows to clear. */
export async function reply(
  threadId: string,
  _prev: FormResult,
  form: FormData,
): Promise<FormResult> {
  const me = await currentOrganiser();
  if (!me) redirect(`/login?next=/inbox/${threadId}`);
  try {
    await sendMessage(me.id, threadId, {
      body: form.get("body"),
      photos: photosFrom(form),
      context: web("thread"),
    });
    revalidatePath(`/inbox/${threadId}`);
    return { ok: Date.now() };
  } catch (e) {
    if (e instanceof InboxError) return { error: e.message };
    throw e;
  }
}
