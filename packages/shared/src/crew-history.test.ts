import { describe, expect, it } from "vitest";
import { agoLabel, crewPlaces, crewStats, sortPlaces, type HistoryPlan } from "./crew-history";

const now = Date.parse("2026-12-09T08:00:00Z");
const p = (x: Partial<HistoryPlan>): HistoryPlan => ({ slug: "s", starts_at: "2026-11-20T08:00:00Z", status: "wrapped", venue_name: null, venue_place_id: null, stars: [], ...x });

const plans = [
  p({ slug: "a", venue_name: "Ichiran", venue_place_id: "p1", starts_at: "2026-10-01T08:00:00Z", stars: [4, 5] }),
  p({ slug: "b", venue_name: "Ichiran", venue_place_id: "p1", starts_at: "2026-11-27T08:00:00Z", stars: [3] }),
  p({ slug: "c", venue_name: "Mum's place", starts_at: "2026-11-01T08:00:00Z" }),
  p({ slug: "d", venue_name: "Messina", venue_place_id: "p2", starts_at: "2025-12-20T08:00:00Z", stars: [5] }),
  p({ slug: "e", venue_name: "Called off", status: "cancelled" }),
  p({ slug: "f", venue_name: "Soon", starts_at: "2026-12-20T08:00:00Z" }),
  p({ slug: "g", starts_at: "2026-12-01T08:00:00Z" }),
];

describe("crewPlaces", () => {
  it("groups visits, latest first, with the average rating", () => {
    const got = crewPlaces(plans, now);
    expect(got.map((x) => x.name)).toEqual(["Ichiran", "Mum's place", "Messina"]);
    expect(got[0]).toMatchObject({ visits: 2, last_slug: "b", rating: 4, ratings: 3 });
    expect(got[1]).toMatchObject({ place_id: null, rating: null });
  });
  it("sorts by best rated, unrated last", () => {
    expect(sortPlaces(crewPlaces(plans, now), "rated").map((x) => x.name)).toEqual(["Messina", "Ichiran", "Mum's place"]);
  });
});

describe("crewStats", () => {
  it("counts this year, the last time and the top spot", () => {
    expect(crewStats(plans, now)).toEqual({ this_year: 4, last_at: "2026-12-01T08:00:00Z", top_spot: { name: "Ichiran", place_id: "p1", visits: 2 } });
  });
  it("is empty for a new crew", () => {
    expect(crewStats([], now)).toEqual({ this_year: 0, last_at: null, top_spot: null });
  });
});

describe("agoLabel", () => {
  it("reads like a mate would say it", () => {
    expect(agoLabel("2026-12-09T01:00:00Z", now)).toBe("Today");
    expect(agoLabel("2026-12-08T01:00:00Z", now)).toBe("Yesterday");
    expect(agoLabel("2026-11-27T08:00:00Z", now)).toBe("12 days ago");
    expect(agoLabel("2026-10-01T08:00:00Z", now)).toBe("2 months ago");
    expect(agoLabel("2025-10-01T08:00:00Z", now)).toBe("Over a year ago");
  });
});
