"use server";

import type { PlaceInfo } from "@dibs/shared/api";
import { placesOf } from "@/lib/place-ids";
import { placeCard } from "@/lib/places";
import { store } from "@/lib/store";
import { loadPlan } from "@/lib/viewer";

/**
 * Everything about one place for the place page (photos, hours, website, phone, summary,
 * reviews), the same `?full=1` details the app gets from `GET /api/v1/places/:id`.
 *
 * Each load is billed, so it's only for someone who can see this plan, and only for a place that's
 * on it: a vote option (even one taken off since, through Dibby's messages), or the place it's at.
 * Nothing but the place ID is ever kept (Places terms). Null when it can't be loaded.
 */
export async function placeDetails(slug: string, placeId: string): Promise<PlaceInfo | null> {
  if (typeof slug !== "string" || typeof placeId !== "string" || !placeId) return null;
  const view = await loadPlan(slug);
  if (!view) return null;
  let onPlan = view.plan.venue_place_id === placeId;
  if (!onPlan) {
    const [options, messages] = await Promise.all([store.listOptions(view.plan.id), store.listMessages(view.plan.id)]);
    onPlan = options.some((o) => o.place_id === placeId) || messages.some((m) => placesOf(m.template).includes(placeId));
  }
  if (!onPlan) return null;
  const card = await placeCard(placeId, { full: true });
  if (!card) return null;
  return {
    place_id: card.placeId,
    name: card.name,
    address: card.address,
    kind: card.kind,
    rating: card.rating,
    ratings: card.ratings,
    price: card.price,
    open_now: card.openNow,
    photo: card.photo,
    maps_url: card.mapsUrl,
    ...(card.full ?? {}),
  };
}
