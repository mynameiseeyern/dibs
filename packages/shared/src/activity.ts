// Activity (ARV-172): the plan's chat became a feed of what's happened on the plan (who's in,
// votes, what got locked in, what Dibby did) plus short notes from the hosts. Talking it out
// happens in the group chat people already have; the plan hands off to it instead of replacing it.

import type { PlanMember } from "./types";

/** What the screen and its button are called. */
export const ACTIVITY = "Activity";

/** Who can post a note: the organiser and co-hosts, with an account, while they can take part. */
export function canPostNote(me: Pick<PlanMember, "role" | "user_id"> | null, access: "full" | "read" | "hidden"): boolean {
  return Boolean(me && me.user_id && access === "full" && (me.role === "organiser" || me.role === "cohost"));
}

/** What everyone else sees where the composer was, and the error an older app gets if it posts. */
export const NOTES_ONLY = "Only hosts post here. Talk it out in your group chat.";

/** The host's composer. */
export const NOTE_PLACEHOLDER = "A note for everyone, or @dibby…";

/** The newest thing on the plan, in one line, for the plan page's Activity row, and which message it is (for the face). Oldest first or not. */
export function latest<M extends { kind: string; body: string; author: string | null; at: string }>(messages: M[]): { line: string; from: M } | null {
  const last = messages.reduce<M | null>((a, m) => (!a || m.at >= a.at ? m : a), null);
  if (!last) return null;
  const body = last.body.replace(/\s+/g, " ").trim();
  return { line: last.kind === "text" && last.author ? `${last.author.split(" ")[0]}: ${body}` : body, from: last };
}
export const latestLine = (messages: Parameters<typeof latest>[0]): string | null => latest(messages)?.line ?? null;
