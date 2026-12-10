import "server-only";
import { dibbyPlaceIds } from "@dibs/shared/dibby-places";
import { store } from "./store";

export { optionByDibby, venueByDibby } from "@dibs/shared/dibby-places";

/** The places Dibby put on this plan's vote, for "Picked by Dibby" (rules in `packages/shared/src/dibby-places.ts`). */
export const dibbyPlaces = async (planId: string): Promise<Set<string>> => dibbyPlaceIds(await store.listDibbyTemplates(planId));
