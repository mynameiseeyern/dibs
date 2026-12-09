// Crew memory (ARV-100): what Dibby knows about a crew. Pure, so it's tested.
//
// Learned: worked out from the crew's own past plans each time (usual areas, places they've been,
// days and times that tend to work), never stored as AI output. Anyone in the crew can remove a
// learned fact; it stays removed. Food: each member's own likes and dislikes, picked from a fixed
// list so nothing health-related (allergies, conditions) or abusive goes in. Only they change
// theirs, and leaving the crew removes them. Dibby sees the crew's food as counts, never names.

import { sydneyDate, sydneyTime } from "./when";

export const MEMORY_KINDS = ["area", "place", "time"] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];
export const isMemoryKind = (v: unknown): v is MemoryKind => typeof v === "string" && (MEMORY_KINDS as readonly string[]).includes(v);

/** Food people can pick. Tastes and diets only: no allergies or anything health-related (v1). */
export const FOOD_LIKES = [
  "Vegetarian", "Vegan", "Spicy", "Asian", "Japanese", "Korean", "Thai", "Chinese", "Vietnamese", "Indian",
  "Italian", "Mexican", "Middle Eastern", "Pizza", "Burgers", "Seafood", "BBQ", "Brunch", "Desserts", "Pub food",
] as const;
export const FOOD_DISLIKES = ["Spicy", "Seafood", "Pork", "Beef", "Red meat", "Mushrooms", "Coriander", "Olives", "Raw fish", "Offal", "Fast food", "Pub food"] as const;
export const MAX_FOOD = 8;

/** Only known labels, each once, at most MAX_FOOD. */
export function cleanFood(raw: unknown, allowed: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const v of raw) if (typeof v === "string" && allowed.includes(v)) seen.add(v);
  return [...seen].slice(0, MAX_FOOD);
}

/** A past crew plan, as much as memory needs. */
export interface PastPlan {
  area: string | null;
  venue_name: string | null;
  venue_place_id: string | null;
  venue_address: string | null;
  starts_at: string | null;
  status: "voting" | "locked" | "wrapped" | "cancelled";
}

export interface Learned {
  kind: MemoryKind;
  /** Stable id for removing it: "area:newtown", "place:<place id or name>", "time:fri-evening". */
  key: string;
  label: string;
  /** How many of the crew's plans it came from. */
  count: number;
}

const AU_STATE = /\b(NSW|VIC|QLD|SA|WA|TAS|ACT|NT)\b/;

/** "123 King St, Newtown NSW 2042, Australia" → "Newtown". Null when it can't tell. */
export function suburbOf(address: string | null): string | null {
  if (!address) return null;
  for (const part of address.split(",").map((s) => s.trim())) {
    const m = part.match(AU_STATE);
    if (m && m.index && m.index > 0) {
      const name = part.slice(0, m.index).trim();
      if (name && !/\d/.test(name)) return name;
    }
  }
  return null;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function daypart(hhmm: string): string | null {
  if (hhmm === "00:00") return null;
  const h = Number(hhmm.slice(0, 2));
  if (h < 4) return "late";
  if (h < 11) return "morning";
  if (h < 14) return "lunch";
  if (h < 17) return "arvo";
  return "evening";
}

/** "Fri evening" for a start, in Sydney. Null with no time (a whole day). */
export function slotOf(startsAt: string | null): { key: string; label: string } | null {
  if (!startsAt) return null;
  const d = new Date(startsAt);
  if (Number.isNaN(d.getTime())) return null;
  const part = daypart(sydneyTime(d));
  if (!part) return null;
  const day = DAYS[new Date(`${sydneyDate(d)}T12:00:00Z`).getUTCDay()] ?? "";
  return { key: `${day.toLowerCase()}-${part}`, label: `${day} ${part}` };
}

const keyOf = (kind: MemoryKind, id: string) => `${kind}:${id.toLowerCase()}`;

/**
 * What a crew's plans say about it: plans that happened (started, not called off), most first.
 * An area needs two plans to count as usual; a place or time one. `hidden` keys are left out.
 */
export function learn(plans: PastPlan[], now: number, hidden: ReadonlySet<string> = new Set()): Learned[] {
  const tally = new Map<string, Learned>();
  const add = (kind: MemoryKind, id: string, label: string) => {
    const key = keyOf(kind, id);
    const t = tally.get(key);
    if (t) t.count++;
    else tally.set(key, { kind, key, label, count: 1 });
  };
  for (const p of plans) {
    if (p.status === "cancelled" || !p.starts_at || Date.parse(p.starts_at) > now) continue;
    const area = suburbOf(p.venue_address) ?? p.area?.trim() ?? null;
    if (area) add("area", area, area);
    if (p.venue_name) add("place", p.venue_place_id ?? p.venue_name, p.venue_name);
    const slot = slotOf(p.starts_at);
    if (slot) add("time", slot.key, slot.label);
  }
  return [...tally.values()]
    .filter((l) => !hidden.has(l.key) && (l.kind !== "area" || l.count >= 2))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export interface FoodCount {
  label: string;
  count: number;
}

/** Everyone's picks as counts, most first: no names. */
export function tallyFood(lists: string[][]): FoodCount[] {
  const n = new Map<string, number>();
  for (const l of lists) for (const f of new Set(l)) n.set(f, (n.get(f) ?? 0) + 1);
  return [...n].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/**
 * The lines Dibby reads for a crew plan, or null when there's nothing yet. Food is counts only,
 * and Dibby's told never to say who. Times are for context: Dibby never sets a time from them.
 */
export function memoryBrief(learned: Learned[], likes: FoodCount[], dislikes: FoodCount[]): string | null {
  const of = (kind: MemoryKind, n: number) => learned.filter((l) => l.kind === kind).slice(0, n);
  const areas = of("area", 3);
  const places = of("place", 12);
  const times = of("time", 3);
  const lines = [
    areas.length ? `Usual areas: ${areas.map((a) => `${a.label} (${a.count} plans)`).join(", ")}` : "",
    places.length ? `Places they've been: ${places.map((p) => p.label).join(", ")}` : "",
    times.length ? `Times that tend to work: ${times.map((t) => t.label).join(", ")}` : "",
    likes.length ? `Food some of them like: ${likes.slice(0, 8).map((f) => `${f.label} (${f.count})`).join(", ")}` : "",
    dislikes.length ? `Food some of them avoid: ${dislikes.slice(0, 8).map((f) => `${f.label} (${f.count})`).join(", ")}` : "",
  ].filter(Boolean);
  if (!lines.length) return null;
  return [
    "Crew memory (from this crew's past plans, and food likes members chose to share):",
    ...lines.map((l) => `- ${l}`),
    "Use it when it helps, and say so in a few words when you do, e.g. 'You lot usually go Newtown way, so I looked there.'",
    "If nobody names a place, look in their usual area. If they want something new, skip places they've been. Steer away from food some of them avoid.",
    "Never say who likes or avoids what. Never set a day or time from this memory.",
  ].join("\n");
}

// ---------- API shapes (add-only) ----------

/** `GET /api/v1/crews/:id/memory`: the "What Dibby knows" page. */
export interface CrewMemory {
  learned: Learned[];
  /** What someone removed, so it can be brought back. */
  removed: Learned[];
  /** Your own food picks for this crew. Only you change them. */
  mine: { likes: string[]; dislikes: string[] };
  /** The whole crew's picks, as counts. */
  crew: { likes: FoodCount[]; dislikes: FoodCount[] };
  /** The lists people pick from. */
  options: { likes: string[]; dislikes: string[] };
}

/** `POST /api/v1/crews/:id/memory`: remove a learned fact, or bring it back. */
export interface MemoryChange {
  action: "remove" | "restore";
  key: string;
}

/** `PUT /api/v1/crews/:id/memory`: your own food picks. */
export interface FoodPicks {
  likes: string[];
  dislikes: string[];
}
