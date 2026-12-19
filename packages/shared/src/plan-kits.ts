// Plan kits (Linear project P-ARV-7): the kind of plan (Food, Run, Clubbing…) sets it up. Pure, so it's tested.
// Like plan types and crew kinds, a kit only sets starting defaults when a plan's made: the organiser can
// turn any extra back on or off in Edit plan, and a plan that's already up never changes on its own.
// The type (Two of us, Group, Hosting) says who it's for; the kind says what it is. They don't overlap.

import type { PlanExtra } from "./plans";

/** Pieces a kit turns on. Built one by one (ARV-153, ARV-154): until then they're only listed here. */
export type KitFeature = "bring_list" | "private_details";

/** Optional fields a kit shows in the preview and Edit plan (ARV-155), never extra make-a-plan steps. */
export type KitField = "cost_per_head" | "meeting_point" | "home_by" | "dress_code" | "cover_charge" | "tickets" | "distance" | "pace";

export interface Kit {
  /** Extras that start off. Everything else starts on. */
  extrasOff: readonly PlanExtra[];
  features: readonly KitFeature[];
  fields: readonly KitField[];
}

/** Custom kinds, no kind, and anything unknown: everything on, like every plan before kits. */
export const PLAIN_KIT: Kit = { extrasOff: [], features: [], fields: [] };

/** Keyed by the preset labels in `PLAN_CATEGORIES` (`cleanCategory` matches them case-blind). */
const KITS: Record<string, Kit> = {
  Food: { extrasOff: [], features: [], fields: ["cost_per_head"] },
  Drinks: { extrasOff: [], features: [], fields: ["meeting_point", "home_by"] },
  // Everyone pays their own way in.
  Clubbing: { extrasOff: ["bills"], features: [], fields: ["dress_code", "cover_charge", "tickets", "meeting_point"] },
  // Just the place and the time.
  Coffee: { extrasOff: ["chat", "bills", "recap"], features: [], fields: [] },
  Walk: { extrasOff: ["bills"], features: [], fields: ["meeting_point", "distance"] },
  Run: { extrasOff: ["bills"], features: [], fields: ["meeting_point", "distance", "pace"] },
  Sport: { extrasOff: [], features: ["bring_list"], fields: [] },
  Games: { extrasOff: [], features: ["bring_list", "private_details"], fields: [] },
  Social: { extrasOff: [], features: ["bring_list", "private_details"], fields: [] },
  // Tickets never go on the bill (everyone buys their own); food after still can.
  Event: { extrasOff: [], features: [], fields: ["tickets"] },
};

export function kitFor(category: string | null | undefined): Kit {
  return (category && KITS[category]) || PLAIN_KIT;
}

/** What a new plan's `extras_off` starts as. A copy, so it's safe to store. */
export const kitExtrasOff = (category: string | null | undefined): PlanExtra[] => [...kitFor(category).extrasOff];
