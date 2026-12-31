import "server-only";
import { canNudge } from "@dibs/shared/ask-dibby";
import { nextCard, type NextCard, type NextPerson } from "@dibs/shared/next-card";
import { countIn, extraOn, pickColour, planAccess } from "@dibs/shared/plans";
import { isGone } from "@dibs/shared/remove-member";
import type { PlanMember } from "@dibs/shared/types";
import { lastNudge } from "./ask-dibby";
import { nameOf } from "./crew-ops";
import { crews } from "./crews";
import { kitDetailFor } from "./plan-kit-view";
import { siteUrl } from "./site";
import type { PlanView } from "./viewer";

/** The plan's next thing to do for whoever's looking (rules in @dibs/shared/next-card), for the web page and the app. */
export async function nextCardFor(view: PlanView, shareText: string): Promise<NextCard | null> {
  const { plan, members, me, isHost } = view;
  if (!me || plan.status !== "locked" || planAccess(me).level === "hidden") return null;
  const person = (m: PlanMember) => ({ id: m.id, name: m.display_name, colour: m.colour });
  const pending = members.filter((m) => !m.rsvp && !m.waitlisted && !isGone(m));
  // Only looked up when they could matter.
  const [kit, not_seen, nudged] = await Promise.all([kitDetailFor(view).catch(() => null), isHost ? crewNotSeen(view) : [], isHost && me.user_id && pending.length && extraOn(plan, "chat") ? lastNudge(view) : undefined]);
  return nextCard({
    status: plan.status,
    starts_at: plan.starts_at,
    duration_mins: plan.duration_mins,
    host: isHost,
    in: me.rsvp === "in" && !me.waitlisted,
    going: countIn(members),
    capacity: plan.capacity,
    share: { text: shareText, url: linkIn(shareText) ?? `${siteUrl()}/p/${plan.slug}` },
    pending: pending.map(person),
    not_seen,
    maybes: members.filter((m) => m.rsvp === "maybe" && !m.waitlisted && !isGone(m)).map(person),
    people: members.filter((m) => m.rsvp === "in" && !m.waitlisted).map(person),
    can_nudge: nudged !== undefined && canNudge(nudged),
    bills: extraOn(plan, "bills"),
    details: kit?.details ?? [],
    bringing: kit?.bring.filter((b) => b.mine).map((b) => b.label) ?? [],
  });
}

/** A crew-only plan was put to the whole crew, so whoever isn't on it yet hasn't said. */
async function crewNotSeen({ plan, members }: PlanView): Promise<NextPerson[]> {
  try {
    const { crewId, visibility } = await crews.planCrew(plan);
    if (!crewId || visibility !== "crew") return [];
    const on = new Set(members.map((m) => m.user_id));
    const rows = (await crews.listMembers(crewId)).filter((r) => !on.has(r.user_id));
    const people = await Promise.all(rows.map(async (r) => ({ id: r.user_id, name: await nameOf(r.user_id, true) })));
    return people.flatMap(({ id, name }) => (name ? [{ id, name, colour: pickColour(name, members) }] : []));
  } catch {
    return [];
  }
}

const linkIn = (text: string) => text.match(/https?:\/\/\S+/)?.[0];
