// The organiser takes someone off a plan (from the who's going list, web and app). Not a ban: their
// spot goes, their votes come off and the waitlist moves up, but their chat stays under their name
// and they can join again from the link. The ban is the moderation one (`removeFromPlan`, Report or
// block). The spot's row stays, cut loose from their account or guest pass, so old messages keep
// their name; `isGone` keeps it off every list. Pure: the server action carries it out.

import type { PlanMember } from "./types";

export type RemoveBlock =
  | "self" // that's you: hand the plan over or say you can't go instead
  | "organiser" // the organiser's spot never goes
  | "former" // not anyone any more (already removed, or their account's gone)
  | "bill"; // money: they're on a bill, so taking them off would quietly change the split

type Who = Pick<PlanMember, "id" | "role" | "user_id" | "guest_id">;

export function removeBlock(i: { them: Who; me: Pick<PlanMember, "id">; onBill: boolean }): RemoveBlock | null {
  if (i.them.id === i.me.id) return "self";
  if (i.them.role === "organiser") return "organiser";
  if (!i.them.user_id && !i.them.guest_id) return "former";
  if (i.onBill) return "bill";
  return null;
}

/** What a removed spot becomes: nobody's, can't go, nothing held. Keeps its name for the chat. */
export const REMOVED_PATCH = {
  user_id: null,
  guest_id: null,
  role: "guest",
  rsvp: "out",
  plus_one: false,
  plus_one_name: null,
  waitlisted: false,
  waitlisted_at: null,
  attended: null,
} as const satisfies Partial<PlanMember>;

/**
 * A spot that isn't anyone any more: taken off the plan, removed and banned, or their account was
 * deleted. Left off the who's going list. (Someone added at wrap-up who came last minute has no
 * account or guest pass either, but they're down as going.)
 */
export function isGone(m: Pick<PlanMember, "user_id" | "guest_id" | "rsvp">): boolean {
  return !m.user_id && !m.guest_id && m.rsvp === "out";
}
