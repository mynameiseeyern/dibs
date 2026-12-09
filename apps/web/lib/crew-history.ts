import "server-only";
import { crewPlaces, crewStats, type CrewHistory, type HistoryPlan } from "@dibs/shared/crew-history";
import { crews } from "./crews";
import { store } from "./store";

/**
 * A crew's history (ARV-102, ARV-103): the stats strip on the crew page and Places we've been.
 * From the crew's own plans and their recap stars. Only for people in the crew; a typed-in
 * place's address never leaves the plan, so places go by name.
 */
export async function crewHistory(crewId: string, userId: string, now = Date.now()): Promise<CrewHistory | null> {
  if (!(await crews.roleIn(crewId, userId))) return null;
  const ids = (await crews.crewPlanIds(crewId)).slice(0, 200);
  const plans = (
    await Promise.all(
      ids.map(async (id): Promise<HistoryPlan | null> => {
        const plan = await store.getPlanById(id);
        if (!plan || plan.status === "cancelled" || !plan.starts_at || Date.parse(plan.starts_at) > now) return null;
        const stars = plan.venue_name ? (await store.listRecap(id)).map((r) => r.stars).filter((s): s is number => typeof s === "number") : [];
        return { slug: plan.slug, starts_at: plan.starts_at, status: plan.status, venue_name: plan.venue_name, venue_place_id: plan.venue_place_id, stars };
      })
    )
  ).filter((p): p is HistoryPlan => p !== null);
  return { stats: crewStats(plans, now), places: crewPlaces(plans, now) };
}
