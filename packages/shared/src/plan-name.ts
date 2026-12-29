// Names for plans nobody named: "Dinner at Mr Wong", "Drinks", "Hang". Naming a plan is optional,
// so this works one out from the kind, the time and the place. No AI: it's instant, and nothing's
// sent anywhere. Pure, so it's tested.

import { isWholeDay, sydneyTime } from "./when";

/** Same limit as a typed name. */
const MAX = 80;

export interface NameFacts {
  category?: string | null;
  /** UTC ISO. */
  starts_at?: string | null;
  /** The set place, if there is one. Not one that's only on the vote. */
  venue_name?: string | null;
}

/** Food is named for the meal, when there's a time to go by. */
function meal(startsAt: string | null | undefined): string {
  const d = startsAt ? new Date(startsAt) : null;
  if (!d || Number.isNaN(d.getTime())) return "Bite to eat";
  const hhmm = sydneyTime(d);
  if (isWholeDay(`0000-00-00T${hhmm}`)) return "Bite to eat";
  const h = Number(hhmm.slice(0, 2));
  if (h >= 5 && h < 11) return "Breakfast";
  if (h >= 11 && h < 15) return "Lunch";
  if (h >= 17 && h < 22) return "Dinner";
  return "Bite to eat";
}

export function planName(f: NameFacts): string {
  const what = f.category === "Food" ? meal(f.starts_at) : !f.category || f.category === "Social" ? "Hang" : f.category;
  const full = f.venue_name ? `${what} at ${f.venue_name}` : what;
  return full.length <= MAX ? full : what;
}

/**
 * What to change a plan's name to when its kind, time or place changes, to spread into the patch.
 * Only a name that's exactly what we'd have made up moves; anything else is someone's own words.
 * A place turning up for the first time (the vote locking) doesn't touch it: "Drinks" could well be
 * what they typed, and the plan page shows the place anyway.
 */
export function renamed(plan: NameFacts & { title: string }, patch: NameFacts): { title?: string } {
  if (plan.title !== planName(plan)) return {};
  const after = { category: plan.category, starts_at: plan.starts_at, venue_name: plan.venue_name, ...patch };
  const title = planName(plan.venue_name ? after : { ...after, venue_name: null });
  return title === plan.title ? {} : { title };
}
