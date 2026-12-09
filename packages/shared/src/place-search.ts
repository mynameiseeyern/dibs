// How place search reads what someone typed. Pure, so the server and tests share it.
//
// "Hong Kong street food" is a kind of food: search near you.
// "dumplings Hong Kong" or "ramen in Tokyo" names somewhere: search there.
// Anything else ("thai", "Bondi Icebergs"): let Google read it, then `keepNear` decides.

/** Words a search for a kind of thing ends on (cuisine, dish, venue, activity). Singular or plural. */
const KINDS = [
  "food", "foods", "street food", "cuisine", "eats", "eatery", "restaurant", "diner", "canteen", "kitchen",
  "cafe", "café", "coffee", "brunch", "breakfast", "lunch", "dinner", "supper", "bakery", "dessert", "desserts", "gelato", "ice cream",
  "bar", "pub", "brewery", "wine bar", "cocktails", "cocktail bar", "rooftop", "club", "karaoke", "ktv",
  "bbq", "barbecue", "grill", "hotpot", "hot pot", "yum cha", "dim sum", "dumpling", "noodle", "ramen", "pho", "laksa",
  "sushi", "burger", "pizza", "taco", "kebab", "curry", "fried chicken", "chicken", "steak", "seafood", "bubble tea", "boba", "tea",
  "buffet", "takeaway", "bowling", "arcade", "cinema", "golf", "climbing", "escape room", "spa", "market",
];
const KIND_RE = new RegExp(`\\b(${KINDS.map((k) => k.replace(/ /g, "\\s+")).join("|")})(e?s)?$`, "i");

/** "… in Tokyo", "… near Fitzroy", "… around Box Hill": a place said outright. */
const NAMED_RE = /\b(in|near|around|at)\s+[a-zÀ-￿]/i;

export type PlaceIntent =
  /** A kind of thing ("Hong Kong street food", "korean bbq"): stay near the searcher. */
  | "kind"
  /** A place said outright ("ramen in Tokyo"): search there, wherever the searcher is. */
  | "named"
  /** Could be either ("dumplings Hong Kong", "thai", a venue's name): Google reads it, `keepNear` decides. */
  | "open";

export function placeIntent(query: string): PlaceIntent {
  const q = query.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
  if (NAMED_RE.test(q)) return "named";
  if (KIND_RE.test(q)) return "kind";
  return "open";
}

type Point = { lat: number; lng: number };

/** Straight-line distance in km. */
export function kmApart(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/**
 * After an "open" search biased to where someone is: the near results when most of them are near
 * (they meant around here), and everything, closest first, when most are far (the words named
 * somewhere else, like "dumplings Hong Kong", or nothing's close by).
 */
export function keepNear<P extends Point>(found: P[], here: Point, reachKm: number): P[] {
  const near = found.filter((p) => kmApart(here, p) <= reachKm);
  if (near.length > 0 && near.length * 2 >= found.length) return near;
  return [...found].sort((a, b) => kmApart(here, a) - kmApart(here, b));
}

/** A box around a point, for Places' `locationRestriction` (which only takes rectangles). */
export function boxAround(here: Point, km: number) {
  const dLat = km / 111;
  const dLng = km / (111 * Math.max(0.2, Math.cos((here.lat * Math.PI) / 180)));
  return {
    rectangle: {
      low: { latitude: here.lat - dLat, longitude: here.lng - dLng },
      high: { latitude: here.lat + dLat, longitude: here.lng + dLng },
    },
  };
}
