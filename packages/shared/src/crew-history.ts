// A crew's history (ARV-102 Places we've been, ARV-103 crew stats). Pure, so it's tested.
// Counts plans that happened: they started and weren't called off.

import { sydneyDate } from "./when";

export interface HistoryPlan {
  slug: string;
  starts_at: string | null;
  status: "voting" | "locked" | "wrapped" | "cancelled";
  venue_name: string | null;
  venue_place_id: string | null;
  /** Recap stars people gave it, 1 to 5. */
  stars: number[];
}

export interface CrewPlace {
  /** The Google place ID, or null for a place someone typed in (shown by name only). */
  place_id: string | null;
  name: string;
  /** How many of the crew's plans went there. */
  visits: number;
  /** The last time, ISO. */
  last_at: string;
  /** That plan, to open it. */
  last_slug: string;
  /** Average recap stars across every visit, to one decimal. Null when nobody rated it. */
  rating: number | null;
  ratings: number;
}

export interface CrewStats {
  /** Hangouts this calendar year (Sydney). */
  this_year: number;
  /** When they last hung out, ISO, or null if never. */
  last_at: string | null;
  /** Where they've been most (ties go to the best rated, then the latest). */
  top_spot: { name: string; place_id: string | null; visits: number } | null;
}

const happened = (p: HistoryPlan, now: number) => p.status !== "cancelled" && !!p.starts_at && Date.parse(p.starts_at) <= now;

/** Every place the crew's been, latest first. */
export function crewPlaces(plans: HistoryPlan[], now: number): CrewPlace[] {
  const by = new Map<string, CrewPlace & { sum: number }>();
  for (const p of plans) {
    if (!happened(p, now) || !p.venue_name) continue;
    const key = p.venue_place_id ?? `name:${p.venue_name.trim().toLowerCase()}`;
    const sum = p.stars.reduce((a, b) => a + b, 0);
    const had = by.get(key);
    if (!had) {
      by.set(key, { place_id: p.venue_place_id, name: p.venue_name, visits: 1, last_at: p.starts_at!, last_slug: p.slug, rating: null, ratings: p.stars.length, sum });
      continue;
    }
    had.visits++;
    had.ratings += p.stars.length;
    had.sum += sum;
    if (Date.parse(p.starts_at!) > Date.parse(had.last_at)) Object.assign(had, { last_at: p.starts_at!, last_slug: p.slug, name: p.venue_name });
  }
  return [...by.values()]
    .map(({ sum, ...c }) => ({ ...c, rating: c.ratings ? Math.round((sum / c.ratings) * 10) / 10 : null }))
    .sort((a, b) => Date.parse(b.last_at) - Date.parse(a.last_at));
}

export type PlaceSort = "recent" | "rated";

/** Most recent, or best rated (unrated last, then most recent). */
export function sortPlaces(places: CrewPlace[], by: PlaceSort): CrewPlace[] {
  const recent = (a: CrewPlace, b: CrewPlace) => Date.parse(b.last_at) - Date.parse(a.last_at);
  if (by === "recent") return [...places].sort(recent);
  return [...places].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.visits - a.visits || recent(a, b));
}

export function crewStats(plans: HistoryPlan[], now: number): CrewStats {
  const done = plans.filter((p) => happened(p, now));
  const year = sydneyDate(new Date(now)).slice(0, 4);
  const last = done.reduce<string | null>((l, p) => (!l || Date.parse(p.starts_at!) > Date.parse(l) ? p.starts_at! : l), null);
  const top = [...crewPlaces(plans, now)].sort((a, b) => b.visits - a.visits || (b.rating ?? -1) - (a.rating ?? -1) || Date.parse(b.last_at) - Date.parse(a.last_at))[0];
  return {
    this_year: done.filter((p) => sydneyDate(new Date(p.starts_at!)).startsWith(year)).length,
    last_at: last,
    top_spot: top ? { name: top.name, place_id: top.place_id, visits: top.visits } : null,
  };
}

const DAY = 86_400_000;

/** "Today", "Yesterday", "12 days ago", "3 weeks ago", "2 months ago", "Over a year ago". */
export function agoLabel(iso: string, now: number): string {
  const days = Math.floor((Date.parse(sydneyDate(new Date(now))) - Date.parse(sydneyDate(new Date(iso)))) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 21) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 365) return `${Math.round(days / 30)} months ago`;
  return "Over a year ago";
}

// ---------- API shapes (add-only) ----------

/** `GET /api/v1/crews/:id/history`: the stats strip and Places we've been. */
export interface CrewHistory {
  stats: CrewStats;
  places: CrewPlace[];
}
