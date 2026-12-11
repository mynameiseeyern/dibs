"use server";

import type { PublicRequest, Reaction, UpdateReactions } from "@dibs/shared/community";
import { currentOrganiser } from "@/lib/auth";
import { CommunityError, react, vote } from "@/lib/community";

/** Reactions and upvotes from /inbox, the same calls as the app's routes. */
export type Result<T> = { ok: T } | { error: string };

export async function reactAction(noteId: string, emoji: Reaction | null): Promise<Result<UpdateReactions>> {
  const me = await currentOrganiser();
  if (!me) return { error: "Sign in again." };
  try {
    return { ok: await react(me.id, noteId, emoji) };
  } catch (e) {
    if (e instanceof CommunityError) return { error: e.message };
    console.error("[inbox] react", noteId, e);
    return { error: "Couldn't save that. Try again in a sec." };
  }
}

export async function voteAction(requestId: string, on: boolean): Promise<Result<PublicRequest>> {
  const me = await currentOrganiser();
  if (!me) return { error: "Sign in again." };
  try {
    return { ok: await vote(me.id, requestId, on) };
  } catch (e) {
    if (e instanceof CommunityError) return { error: e.message };
    console.error("[inbox] vote", requestId, e);
    return { error: "Couldn't save that. Try again in a sec." };
  }
}
