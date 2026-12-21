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
