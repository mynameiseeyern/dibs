// What Dibby asks, and what Dibby looks for, by the kind of plan. "What are you after?" with price
// chips suits dinner; a walk wants tracks, a game wants somewhere to play. The web and the app draw
// the question from this, and the server gives `find` to the AI and uses `suits` to drop anything
// Google throws in that isn't it (a cafe on the way to a walk). Pure, so it's tested.

import { PLAN_CATEGORIES } from "./plans";

export interface BriefChoice {
  id: string;
  label: string;
  /** Goes to Dibby with whatever they typed, so it has to read as a request on its own. */
  ask: string;
}

export interface DibbyBrief {
  /** What Dibby asks on the last screen. */
  question: string;
  /** Examples for the big box: the app shows the first, the web cycles through them. Short enough for one line. */
  ideas: readonly string[];
  /** One tap each, pick one. Null: the price chips, for kinds where money's the main question. */
  choices: readonly BriefChoice[] | null;
  /** Examples in the map picker's search box. Missing: the picker's own. */
  picker?: string;
  /** "Three real … for the crew to vote on" */
  spots: string;
  /** For the AI: what to search for. Null: whatever they typed. */
  find: string | null;
  /** Being outside is the point, so shops, cafes and hotels aren't an answer. */
  outdoors: boolean;
}

const c = (label: string, ask: string): BriefChoice => ({ id: label.toLowerCase().replace(/\W+/g, "-"), label, ask });

const PLAIN: DibbyBrief = {
  question: "What are you after?",
  ideas: ["Bowling and beers", "Mini golf", "A rooftop with a view", "Dumplings in Haymarket"],
  choices: null,
  spots: "spots",
  find: null,
  outdoors: false,
};

/** Keyed by the preset labels in `PLAN_CATEGORIES`. */
const BRIEFS: Record<string, DibbyBrief> = {
  Food: {
    ...PLAIN,
    ideas: ["Dumplings in Chatswood", "Ramen near Central", "Cheap tacos in Newtown", "Bottomless brunch"],
    find: "restaurants and places to eat",
  },
  Drinks: {
    ...PLAIN,
    question: "What kind of drinks?",
    ideas: ["A rooftop with a view", "Pub with a beer garden", "Cocktails in the city"],
    choices: [c("Pub", "a good pub"), c("Cocktails", "a cocktail bar"), c("Wine bar", "a wine bar"), c("Rooftop", "a rooftop bar")],
    picker: "A pub, a rooftop, a wine bar…",
    spots: "bars",
    find: "bars, pubs and breweries",
  },
  Clubbing: {
    ...PLAIN,
    question: "What kind of night?",
    ideas: ["Techno till late", "Somewhere with a big dance floor", "R&B night in the city"],
    choices: [c("House and techno", "a house and techno club"), c("Hip hop and R&B", "a hip hop and R&B club"), c("Throwbacks", "a club that plays throwbacks"), c("Live music", "a late night live music venue")],
    picker: "A club, a bar, a venue…",
    spots: "clubs",
    find: "nightclubs, dance clubs and late night music venues, not restaurants",
  },
  Coffee: {
    ...PLAIN,
    question: "What kind of cafe?",
    ideas: ["Good flat whites", "Matcha and a pastry", "Cafe with outdoor seats"],
    choices: [c("Specialty coffee", "a specialty coffee place"), c("Good for a chat", "a quiet cafe that's good for a chat"), c("Pastries", "a cafe with good pastries"), c("Matcha", "a matcha cafe")],
    picker: "A cafe, a roaster, a bakery…",
    spots: "cafes",
    find: "cafes and coffee roasters",
  },
  Walk: {
    question: "What kind of walk?",
    ideas: ["Coastal track with a view", "Waterfall hike", "Easy loop, dog friendly"],
    choices: [c("Easy stroll", "an easy, flat walk"), c("Coastal", "a coastal walk"), c("Bush track", "a bushwalking track"), c("Big hike", "a long, challenging hike")],
    picker: "A track, a park, a lookout…",
    spots: "walks",
    find: "walking tracks, hiking trails, coastal walks, and parks or reserves known for walking. Put 'walking track', 'trail' or 'hike' in the search. Never cafes, restaurants, shops or tour companies",
    outdoors: true,
  },
  Run: {
    question: "What kind of run?",
    ideas: ["Flat 5k by the water", "Hilly trail run", "Parkrun on Saturday"],
    choices: [c("Flat and easy", "a flat, easy running path"), c("By the water", "a waterfront running path"), c("Trail run", "a trail running track"), c("Running track", "an athletics track open to the public")],
    picker: "A park, a path, a running track…",
    spots: "routes",
    find: "running paths, trails, parks with a loop, and athletics tracks. Put 'running track', 'path' or 'trail' in the search. Never running shops, gyms, cafes or restaurants",
    outdoors: true,
  },
  Sport: {
    ...PLAIN,
    question: "What are we playing?",
    ideas: ["Basketball court", "Indoor bouldering", "Tennis court for four"],
    choices: [c("Courts", "sports courts to play on"), c("Ovals and fields", "a sports field or oval"), c("Climbing", "a climbing or bouldering gym"), c("Swim", "a swimming pool")],
    spots: "places to play",
    find: "places to play that sport: courts, fields, pools, climbing gyms, driving ranges. Not sports shops or sports bars",
    picker: "A court, a pool, a climbing gym…",
  },
  Games: {
    ...PLAIN,
    question: "What are we playing?",
    ideas: ["Bowling and beers", "Board game cafe", "Mini golf"],
    choices: [c("Bowling", "bowling"), c("Arcade", "an arcade"), c("Board games", "a board game cafe"), c("Escape room", "an escape room")],
    spots: "places to play",
    find: "places to play games in person: arcades, bowling, board game cafes, escape rooms, mini golf, karaoke. Not game shops",
  },
  Social: {
    ...PLAIN,
    question: "What’s the vibe?",
    ideas: ["Picnic with a view", "Beach day", "Something chill for ten"],
    choices: [c("Picnic", "a park that's good for a picnic"), c("Beach", "a beach to hang out at"), c("Movie", "a cinema"), c("Eat and chat", "somewhere relaxed to eat that's good for groups")],
    find: "places a group of friends can hang out: parks, beaches, cinemas, casual venues",
  },
};

/** Made-up kinds that are really one of ours ("Hiking", "Bushwalk", "Jog"). */
const ALIKE: [RegExp, string][] = [
  [/\b(walks?|walking|hik(e|es|ing)|bush ?walk(s|ing)?|strolls?|trek(king)?)\b/i, "Walk"],
  [/\b(runs?|running|jog(ging)?|parkrun)\b/i, "Run"],
];

/** Dibby's question for a kind of plan. No kind asks the plain one; a made-up kind is searched for by its name. */
export function briefFor(category: string | null | undefined): DibbyBrief {
  const kind = category?.trim();
  if (!kind) return PLAIN;
  const preset = PLAN_CATEGORIES.find((p) => p.label.toLowerCase() === kind.toLowerCase())?.label ?? ALIKE.find(([re]) => re.test(kind))?.[1];
  if (preset && BRIEFS[preset]) return BRIEFS[preset];
  return { ...PLAIN, ideas: [`${kind} near me`, `${kind} for beginners`], find: `places to go for “${kind}”` };
}

/** What's typed and the choice tapped, as one ask. A choice from another kind (they went back and changed it) is dropped. */
export function briefAsk(brief: DibbyBrief, typed: string, choice: string | null): string {
  const picked = brief.choices?.find((x) => x.id === choice)?.ask;
  const text = [typed.trim(), picked].filter(Boolean).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Tell Dibby what you're after…", with examples that fit the kind. */
export function emptyAskError(category: string | null | undefined): string {
  const [a, b] = briefFor(category).ideas;
  return `Tell Dibby what you're after, like “${a}” or “${b}”.`;
}

/** Google's primary types that are never a walk or a run. */
const INDOORS = /restaurant|cafe|coffee|bakery|bar$|^pub$|food|meal|store|shop|market|mall|hotel|motel|hostel|lodging|inn$|travel_agency|tour_|gym|fitness|spa$|salon|office|agency/;
/** They asked for food or a drink as well, so those are fair game. */
const WANTS_INDOORS = /\b(cafes?|café|coffee|brunch|breakfast|lunch|dinner|food|eat|pub|bar|beers?|drinks?|shops?|market)\b/i;

/** Whether a place Google found fits the kind of plan. Unknown types are kept: plenty of tracks don't have one. */
export function suits(category: string | null | undefined, query: string, type: string | null | undefined): boolean {
  if (!briefFor(category).outdoors || !type || WANTS_INDOORS.test(query)) return true;
  return !INDOORS.test(type);
}
