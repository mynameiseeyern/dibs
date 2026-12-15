import "server-only";
import { hasRoom } from "@dibs/shared/plans";
import type { Plan, PlanMember, Rsvp } from "@dibs/shared/types";
import { nudgeOnBail } from "./nudges";
import { fillFromWaitlist } from "./plan-ops";
import { pushToMember } from "./push";
import { store } from "./store";

const firstOf = (m: PlanMember) => m.display_name.split(" ")[0];

/**
 * Saves someone's answer and everything that follows from it: the waitlist, their +1, votes back,
 * co-hosting, and the heads-up in the chat. Used when they answer (`setRsvp`) and when the organiser
 * answers for them (`setMemberRsvp`, with `by`). Callers check who's allowed. → whether they ended up
 * on the waitlist.
 */
export async function changeRsvp(plan: Plan, members: readonly PlanMember[], member: PlanMember, rsvp: Rsvp, by?: PlanMember): Promise<{ waitlisted: boolean }> {
  // Co-hosts have to be going (hostBlock), so a co-host who steps back stops co-hosting.
  const stepsDown = member.role === "cohost" && rsvp !== "in";
  // A +1 belongs to "I'm in": it stays while you're in (even if plus-ones were switched off
  // since), and goes when you step back. Adding one is setPlusOne.
  const plusOne = rsvp === "in" && member.plus_one;

  let waitlisted = false;
  if (rsvp === "in") {
    const others = members.filter((m) => m.id !== member.id);
    // Already holding a spot? Keep it. Otherwise check there's room.
    const holding = member.rsvp === "in" && !member.waitlisted;
    waitlisted = !holding && !hasRoom(others, plan.capacity, plusOne);
  }
  // Gave up a spot (or a +1's)? Worked out before saving, while `member` still says what it was.
  const freedSpot = member.rsvp === "in" && !member.waitlisted && (rsvp !== "in" || (member.plus_one && !plusOne));
  // Keep your place in line if you were already waiting; join the back of it if you're new to it.
  const waitlistedAt = waitlisted ? (member.waitlisted && member.waitlisted_at ? member.waitlisted_at : new Date().toISOString()) : null;
  await store.updateMember(member.id, {
    ...(stepsDown ? { role: "guest" as const } : {}),
    rsvp,
    plus_one: plusOne,
    plus_one_name: plusOne ? (member.plus_one_name ?? null) : null,
    waitlisted,
    waitlisted_at: waitlistedAt,
  });
  // The next person waiting gets it.
  if (freedSpot) await fillFromWaitlist(plan);
  // Only people going vote. Stepping back to maybe or can't go, before the plan starts,
  // takes their vote back so it doesn't decide a night they might not come to.
  const started = Boolean(plan.starts_at && Date.parse(plan.starts_at) <= Date.now());
  if (rsvp !== "in" && plan.status === "voting" && !started) await store.removeVote(plan.id, member.id);
  // Same for "When works?": their ticks come off too.
  if (rsvp !== "in" && !started) await store.removeTimeVotes(plan.id, member.id);

  const first = firstOf(member);
  const say = (body: string) => store.addMessage({ planId: plan.id, memberId: null, kind: "system", body });
  if (by) {
    // Someone else changed it, so the chat always says who. Anyone put down as can't go doesn't
    // get chat pushes any more, so they're told on their own.
    const down = waitlisted ? "on the waitlist" : `down as ${{ in: "going", maybe: "a maybe", out: "can't go" }[rsvp]}`;
    await say(`${firstOf(by)} put ${first} ${down}${stepsDown ? ", so they're not co-hosting any more" : ""}.`);
    if (rsvp === "out") pushToMember(store, member, { title: plan.title, body: `${firstOf(by)} put you ${down}. Not right? Change your answer on the plan.`, url: `/p/${plan.slug}` });
  } else if (stepsDown) {
    // The organiser's lost a pair of hands, so the chat always says so, and Dibby doesn't repeat it.
    await say(rsvp === "out" ? `${first} can't make it, so they're not co-hosting any more.` : `${first}'s a maybe now, so they're not co-hosting any more.`);
  } else if (rsvp === "out" && member.rsvp === "in" && !member.waitlisted) {
    // Was in, now can't go: Dibby gives the crew a heads-up (respects mute volume and the cap).
    await nudgeOnBail(plan, member);
  }
  return { waitlisted };
}
