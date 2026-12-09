// Plan types (ARV-45): one plan object, with defaults that change by who it's for. Pure, so it's tested.
// The type only sets defaults: the organiser can still change any of them in Edit plan.

export const PLAN_TYPES = ["one_on_one", "group", "hosted"] as const;
export type PlanType = (typeof PLAN_TYPES)[number];
export const isPlanType = (v: unknown): v is PlanType => typeof v === "string" && (PLAN_TYPES as readonly string[]).includes(v);

/** Plans from before types, and anything unknown, are group plans. */
export const DEFAULT_TYPE: PlanType = "group";

export const TYPE_LABEL: Record<PlanType, string> = { one_on_one: "Just the two of us", group: "A group", hosted: "I'm hosting" };
/** Short, for a segmented control. */
export const TYPE_SHORT: Record<PlanType, string> = { one_on_one: "Two of us", group: "Group", hosted: "Hosting" };
export const TYPE_HINT: Record<PlanType, string> = {
  one_on_one: "Coffee with a mate. One spot besides you, no plus-ones.",
  group: "Dinner with friends. Vote on where, RSVPs, then split the bill.",
  hosted: "A birthday or open invite. You pick the place, plus-ones welcome, no wheel spins.",
};

export interface TypeDefaults {
  /** Spots, counting you. Null: no limit. */
  capacity: number | null;
  plus_ones: boolean;
  /** Spin the wheel for a bill. */
  spin: boolean;
  /** Where the new-plan flow starts: a place you've got, or a vote. Null: no lean. */
  where: "place" | "vote" | null;
}

export function typeDefaults(type: PlanType): TypeDefaults {
  switch (type) {
    case "one_on_one":
      return { capacity: 2, plus_ones: false, spin: true, where: null };
    case "hosted":
      return { capacity: null, plus_ones: true, spin: false, where: "place" };
    default:
      return { capacity: null, plus_ones: true, spin: true, where: null };
  }
}

/** Whether a bill on this plan can be a wheel spin. Hosted plans don't spin: the host's shouting or everyone chips in. */
export const spinAllowed = (type: PlanType | null | undefined) => typeDefaults(type ?? DEFAULT_TYPE).spin;

/**
 * What switching type changes on a plan that's already up. Spots only shrink to fit people
 * already going (never bumps anyone), and only one-on-one sets a limit; leaving it lifts that limit.
 */
export function switchPatch(type: PlanType, going: number, from: PlanType = DEFAULT_TYPE, capacity: number | null = null): { capacity?: number | null; plus_ones: boolean } {
  const d = typeDefaults(type);
  if (type === "one_on_one") return { capacity: Math.max(d.capacity!, going), plus_ones: d.plus_ones };
  // Leaving one-on-one: its two-spot limit goes too (a limit the host set themselves stays).
  if (from === "one_on_one" && capacity === typeDefaults("one_on_one").capacity) return { capacity: null, plus_ones: d.plus_ones };
  return { plus_ones: d.plus_ones };
}

// ---------- API shapes (add-only) ----------

/** `GET/POST /api/v1/plans/:slug/type`. */
export interface PlanTypeState {
  type: PlanType;
  label: string;
  /** Hosts can change it. */
  can: boolean;
}
