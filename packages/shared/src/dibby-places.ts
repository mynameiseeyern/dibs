// "Picked by Dibby": which places on a plan Dibby put forward. Its messages already carry the
// Google place IDs it added to the vote (`places` in `template`), so nothing new is stored.

type Opt = { place_id: string | null; added_by: string | null };

/** The place IDs across Dibby's messages on a plan. A reply that was undone doesn't count. */
export function dibbyPlaceIds(templates: unknown[]): Set<string> {
  const ids = new Set<string>();
  for (const t of templates) {
    if (!t || typeof t !== "object") continue;
    const { places, undone } = t as { places?: unknown; undone?: unknown };
    if (undone === true || !Array.isArray(places)) continue;
    for (const id of places) if (typeof id === "string") ids.add(id);
  }
  return ids;
}

/** A vote option Dibby added. One a person added themselves isn't, even if Dibby had suggested the same place. */
export const optionByDibby = (o: Opt, picks: Set<string>): boolean => Boolean(o.place_id && !o.added_by && picks.has(o.place_id));

/** The plan's set place is one Dibby put forward (and nobody added it themselves). */
export const venueByDibby = (plan: { venue_place_id: string | null }, options: Opt[], picks: Set<string>): boolean =>
  Boolean(plan.venue_place_id && picks.has(plan.venue_place_id) && !options.some((o) => o.place_id === plan.venue_place_id && o.added_by));
