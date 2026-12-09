// How place search reads what someone typed. Pure, so the server and tests share it.
//
// "Hong Kong street food" is a kind of food: search near you.
// "dumplings Hong Kong" or "ramen in Tokyo" names somewhere: search there.
// Anything else ("thai", "Bondi Icebergs"): let Google read it, then `keepNear` decides.

/**
 * Words a search for a kind of thing ends on: cuisines, dishes, drinks, venues, things to do.
 * Singular is enough ("bar" covers "bars"). Written for how uni students in Australia search.
 * Add to it when a search for a kind of thing wanders off to another city.
 */
const KINDS = [
  // Cuisines (a nationality on its own, or "Hong Kong style")
  "thai", "korean", "japanese", "chinese", "cantonese", "sichuan", "szechuan", "shanghainese", "taiwanese", "hk style", "hong kong style",
  "vietnamese", "malaysian", "singaporean", "indonesian", "filipino", "indian", "nepalese", "sri lankan", "pakistani", "afghan",
  "lebanese", "turkish", "greek", "middle eastern", "persian", "israeli", "ethiopian", "african", "moroccan",
  "italian", "french", "spanish", "portuguese", "german", "mexican", "latin", "peruvian", "brazilian", "argentinian", "american", "southern",
  "vegan", "vegetarian", "plant based", "halal", "gluten free", "healthy", "fusion", "asian", "western",
  // Food words and meals
  "food", "street food", "cuisine", "eats", "late night eats", "feed", "pub feed", "eatery", "restaurant", "diner", "canteen", "kitchen", "food court", "hawker",
  "brekkie", "breakfast", "brunch", "bottomless brunch", "lunch", "dinner", "supper", "snack", "share plates", "degustation", "omakase", "buffet", "takeaway",
  // Dishes
  "bbq", "barbecue", "kbbq", "korean bbq", "grill", "hotpot", "hot pot", "malatang", "yum cha", "dim sum", "dumpling", "xiao long bao", "bao",
  "noodle", "ramen", "udon", "pho", "laksa", "banh mi", "bun cha", "dosa", "curry", "biryani", "kebab", "snack pack", "hsp", "souvlaki", "gozleme",
  "sushi", "sashimi", "katsu", "donburi", "izakaya", "yakitori", "poke", "burrito", "taco", "pizza", "pasta", "burger", "hot dog", "wings",
  "fried chicken", "korean fried chicken", "chicken", "parma", "parmi", "schnitty", "schnitzel", "steak", "seafood", "fish and chips", "oyster",
  "salad", "bowl", "acai", "sandwich", "toastie", "bagel", "croissant", "pastry", "bakery", "patisserie", "cake", "donut", "doughnut", "churros",
  "dessert", "dessert bar", "gelato", "ice cream", "soft serve", "bingsu", "waffle", "pancake", "crepe", "cookie", "chocolate",
  // Drinks
  "coffee", "cafe", "café", "matcha", "bubble tea", "boba", "milk tea", "tea", "tea house", "juice", "smoothie",
  "drinks", "bevs", "bar", "pub", "rooftop", "rooftop bar", "beer garden", "brewery", "wine bar", "cocktail", "cocktail bar", "speakeasy",
  "jazz bar", "sports bar", "happy hour", "rsl", "bowlo", "bowling club", "nightclub", "karaoke", "ktv", "live music", "gig",
  // Things to do
  "bowling", "arcade", "cinema", "movies", "mini golf", "golf", "driving range", "topgolf", "bouldering", "climbing", "escape room", "axe throwing",
  "laser tag", "go kart", "go karts", "trampoline park", "ice skating", "roller skating", "board game cafe", "board games", "trivia", "pub trivia",
  "comedy", "pottery", "paint and sip", "cooking class", "dance class", "pilates", "yoga", "run club", "gym", "sauna", "bathhouse", "spa", "massage",
  "cat cafe", "picnic spot", "study spot", "photo booth",
  // Left out on purpose: park, beach, market, gallery, museum, zoo, library, club, walk. They end real
  // place names too ("Bondi Beach", "Albert Park", "Queen Vic Market"), so Google reads those itself.
];
const KIND_RE = new RegExp(`\\b(${KINDS.map((k) => k.replace(/ /g, "\\s+")).join("|")})(e?s)?$`, "i");

/**
 * Words people tack on the end that say nothing about where: "dumplings open late",
 * "bars near me", "cheap eats for groups". Trimmed before reading the rest.
 */
const TRAILING_RE =
  /\s+(near\s+(me|here|us|by)|nearby|close\s+by|around\s+(me|here)|open\s+(now|late|today|tonight)|late(\s+night)?|tonight|today|this\s+(arvo|weekend)|tmrw|tomorrow|cheap|good|best|top\s+rated|for\s+(groups?|birthdays?|a\s+date|dates|friends|uni\s+students|students|large\s+groups)|with\s+(friends|mates)|bookable|that\s+take\s+bookings)$/i;

/** "near me" and friends: stay right here. */
const HERE_RE = /\b(near\s+(me|here|us|by)|nearby|close\s+by|around\s+(me|here))\b/i;

/** What to send Google: "near me" and friends dropped, since where they are goes as coordinates. */
export function placeQuery(query: string): string {
  const q = query.trim().replace(/\s+/g, " ").replace(HERE_RE, " ").replace(/\s+/g, " ").trim();
  return q || query.trim();
}

/** "… in Tokyo", "… near Fitzroy", "… around Box Hill": a place said outright. */
const NAMED_RE = /\b(in|near|around|at)\s+[a-z\u00c0-\uffff]/i;

export type PlaceIntent =
  /** A kind of thing ("Hong Kong street food", "korean bbq"): stay near the searcher. */
  | "kind"
  /** A place said outright ("ramen in Tokyo"): search there, wherever the searcher is. */
  | "named"
  /** Could be either ("dumplings Hong Kong", "thai", a venue's name): Google reads it, `keepNear` decides. */
  | "open";

export function placeIntent(query: string): PlaceIntent {
  let q = query.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
  // "bars near me" means here, not a place called "me".
  if (HERE_RE.test(q)) return "kind";
  // Trim "open late", "cheap", "for groups"… (again for "cheap dumplings open late for groups").
  for (let i = 0; i < 3; i++) q = q.replace(TRAILING_RE, "");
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
