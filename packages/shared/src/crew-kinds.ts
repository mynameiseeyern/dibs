// Crew kinds: what sort of crew it is. Picked when a crew is made, and it only sets starting
// defaults: the crew can still change any of them. Pure, so it's tested.

import type { PlanVisibility } from "./crews";

export const CREW_KINDS = ["mates", "sports", "house", "trip", "club", "work"] as const;
export type CrewKind = (typeof CREW_KINDS)[number];
export const isCrewKind = (v: unknown): v is CrewKind => typeof v === "string" && (CREW_KINDS as readonly string[]).includes(v);

/** Crews from before kinds, and anything unknown, are mates. */
export const DEFAULT_CREW_KIND: CrewKind = "mates";
export const asCrewKind = (v: unknown): CrewKind => (isCrewKind(v) ? v : DEFAULT_CREW_KIND);

export interface CrewKindCopy {
  label: string;
  /** One line on the picker card. */
  line: string;
  /** Under the name step's heading once it's picked. */
  pitch: string;
  /** Placeholder for the crew's name. */
  example: string;
}

export const CREW_KIND_COPY: Record<CrewKind, CrewKindCopy> = {
  mates: { label: "Mates", line: "Open and easy. Anyone can plan.", pitch: "Your regular lot. Anyone in the crew can make a plan.", example: "Dumpling Gang" },
  sports: { label: "Sports team", line: "Same crew, same game, every week.", pitch: "The team. Keep the games, the subs and the court fee in one place.", example: "Sunday Futsal" },
  house: { label: "Housemates", line: "Small, closed, shared costs.", pitch: "Just the house. Dinners, bills and who owes who.", example: "Number 12" },
  trip: { label: "Trip", line: "Has dates, then it wraps up.", pitch: "Everyone going. Plans for each day and the bills from the trip.", example: "Tokyo 2027" },
  club: { label: "Club or society", line: "Big group, a few organisers.", pitch: "Lots of members, a few people running events.", example: "UNSW Hiking" },
  work: { label: "Work crew", line: "Knock-offs and team lunches.", pitch: "Friday drinks and team lunches. Plans are easy to open up to the office.", example: "Friday Knock-offs" },
};

export interface CrewKindDefaults {
  /** Who a new crew plan is for when the maker doesn't say: the crew alone, or anyone with the link. */
  planVisibility: PlanVisibility;
}

export function crewKindDefaults(kind: CrewKind): CrewKindDefaults {
  switch (kind) {
    case "work":
      // Knock-offs spill past the crew: easy to drop the link in the office chat.
      return { planVisibility: "link" };
    default:
      return { planVisibility: "crew" };
  }
}
