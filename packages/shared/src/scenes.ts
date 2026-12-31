// Which painted scene a plan's lit card gets (scene-art.ts draws it). A host can choose one in Edit
// plan (`plans.scene`); otherwise it matches the plan: the kind, or words in a made-up kind or the
// title ("Camping weekend"), or the rooftops, which fit anything. The sky follows the start time, and
// each person going adds one more thing (a lit window, an umbrella). Tested in scenes.test.ts.

import { isWholeDay, sydneyTime } from "./when";

export const SCENES = [
  { id: "food", label: "Dumplings" },
  { id: "drinks", label: "Rooftop bar" },
  { id: "club", label: "Dance floor" },
  { id: "coffee", label: "Corner cafe" },
  { id: "walk", label: "Hills" },
  { id: "run", label: "Harbour run" },
  { id: "sport", label: "Half court" },
  { id: "games", label: "Games table" },
  { id: "social", label: "House party" },
  { id: "event", label: "On stage" },
  { id: "beach", label: "Beach" },
  { id: "trip", label: "Campfire" },
  { id: "town", label: "Rooftops" },
] as const;
export type SceneId = (typeof SCENES)[number]["id"];
export const isScene = (v: unknown): v is SceneId => SCENES.some((s) => s.id === v);
export const sceneLabel = (id: SceneId) => SCENES.find((s) => s.id === id)!.label;

export type SceneSky = "early" | "day" | "arvo" | "evening" | "night";

/** The kinds that name a scene outright. Social's last: "Beach day" is often filed under it. */
const KIND: Record<string, SceneId> = { food: "food", drinks: "drinks", clubbing: "club", coffee: "coffee", walk: "walk", run: "run", sport: "sport", games: "games", event: "event" };

/** Words that give a plan away, checked in this order. Whole words, so "running late" isn't a run. */
const WORDS: [SceneId, RegExp][] = [
  ["beach", /\b(beach|surf(ing)?|swim(ming)?|snorkel(ling)?|ocean|picnic by the sea)\b/i],
  ["trip", /\b(camp(ing)?|glamping|road ?trip|trip|getaway|weekend away|ski(ing)?|snow|cabin|airbnb)\b/i],
  ["social", /\b(birthday|bday|b-day|party|house ?warming|farewell|baby shower|engagement|reunion|bbq|barbecue)\b/i],
  ["event", /\b(gig|concert|comedy|show|festival|theatre|musical|karaoke|open mic|movies?|cinema|film|exhibition)\b/i],
  ["games", /\b(board ?games?|game night|games|trivia|poker|mahjong|cards|bowling|arcade|escape room|d&d)\b/i],
  ["sport", /\b(basketball|footy|soccer|futsal|tennis|padel|pickleball|badminton|squash|golf|climb(ing)?|bouldering|cricket|netball|volleyball|gym|yoga|pilates)\b/i],
  ["run", /\b(run|jog|parkrun|marathon|5k|10k)\b/i],
  ["walk", /\b(walk|hike|hiking|bushwalk|stroll)\b/i],
  ["club", /\b(club(bing)?|rave|dance|dancing|dj)\b/i],
  ["coffee", /\b(coffees?|cafe|café|flat whites?|matcha|cuppa)\b/i],
  ["drinks", /\b(drinks?|bar|pub|beers?|wine|cocktails?|spritz(es)?|happy hour|soju)\b/i],
  ["food", /\b(dinner|lunch|brunch|breakfast|yum cha|dumplings?|ramen|pho|sushi|pizza|tacos?|burgers?|hot ?pot|kbbq|noodles|feast|eats?|food)\b/i],
];
const fromWords = (t: string | null | undefined) => (t ? (WORDS.find(([, re]) => re.test(t))?.[0] ?? null) : null);

/** The scene that matches a plan, before anyone chooses. */
export function matchScene(category: string | null | undefined, title: string | null | undefined): SceneId {
  const kind = category?.trim().toLowerCase() ?? "";
  if (Object.hasOwn(KIND, kind)) return KIND[kind]!;
  return (kind !== "social" ? fromWords(category) : null) ?? fromWords(title) ?? (kind === "social" ? "social" : "town");
}

/** Sydney time of day. A whole day, or no time yet, is daytime. */
export function skyAt(startsAt: string | null | undefined): SceneSky {
  if (!startsAt || Number.isNaN(Date.parse(startsAt))) return "day";
  const t = sydneyTime(new Date(startsAt));
  if (isWholeDay(`0000-00-00T${t}`)) return "day";
  const h = Number(t.slice(0, 2));
  if (h < 4 || h >= 22) return "night";
  if (h < 8) return "early";
  if (h < 16) return "day";
  return h < 19 ? "arvo" : "evening";
}

const HOUR = 3_600_000;
/** It's been and gone: when it ends, or with no end time six hours after the start (the day after for a plan with no time). */
export function planOver(startsAt: string | null | undefined, now = Date.now(), mins?: number | null): boolean {
  const at = startsAt ? Date.parse(startsAt) : NaN;
  if (Number.isNaN(at)) return false;
  if (mins) return now >= at + mins * 60_000;
  return now >= at + (isWholeDay(`0000-00-00T${sydneyTime(new Date(at))}`) ? 24 : 6) * HOUR;
}

export interface PlanScene {
  id: SceneId;
  sky: SceneSky;
  /** How many things to draw: one per person going. */
  going: number;
  /** Afterwards: the rooftops at night, Dibby asleep. */
  over: boolean;
}

export function planScene(p: { scene?: string | null; category: string | null; title: string; starts_at: string | null; duration_mins?: number | null; going: number; wrapped?: boolean }, now = Date.now()): PlanScene {
  const over = Boolean(p.wrapped) || planOver(p.starts_at, now, p.duration_mins);
  if (over) return { id: "town", sky: "night", going: 1, over };
  return { id: isScene(p.scene) ? p.scene : matchScene(p.category, p.title), sky: skyAt(p.starts_at), going: Math.max(0, p.going), over };
}
