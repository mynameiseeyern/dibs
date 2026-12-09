import { describe, expect, it } from "vitest";
import { cleanFood, FOOD_DISLIKES, FOOD_LIKES, learn, memoryBrief, slotOf, suburbOf, tallyFood, type PastPlan } from "./crew-memory";

const now = Date.parse("2026-12-09T00:00:00Z");
const plan = (p: Partial<PastPlan>): PastPlan => ({ area: null, venue_name: null, venue_place_id: null, venue_address: null, starts_at: "2026-11-20T08:00:00Z", status: "wrapped", ...p });

describe("suburbOf", () => {
  it("finds the suburb before the state", () => {
    expect(suburbOf("123 King St, Newtown NSW 2042, Australia")).toBe("Newtown");
    expect(suburbOf("Shop 4/1 Dixon St, Haymarket NSW 2000")).toBe("Haymarket");
    expect(suburbOf("Somewhere overseas")).toBeNull();
    expect(suburbOf(null)).toBeNull();
  });
});

describe("slotOf", () => {
  it("names the Sydney day and part of the day", () => {
    expect(slotOf("2026-11-20T08:00:00Z")).toEqual({ key: "fri-evening", label: "Fri evening" }); // 7pm Fri AEDT
    expect(slotOf("2026-11-21T22:00:00Z")).toEqual({ key: "sun-morning", label: "Sun morning" }); // 9am Sun
  });
  it("skips whole days and no time", () => {
    expect(slotOf("2026-11-21T13:00:00Z")).toBeNull(); // midnight Sydney
    expect(slotOf(null)).toBeNull();
  });
});

describe("learn", () => {
  const plans = [
    plan({ venue_name: "Ichiran", venue_place_id: "p1", venue_address: "1 Dixon St, Haymarket NSW 2000" }),
    plan({ venue_name: "Mary's", venue_place_id: "p2", venue_address: "6 Mary St, Newtown NSW 2042" }),
    plan({ venue_name: "Ichiran", venue_place_id: "p1", venue_address: "1 Dixon St, Haymarket NSW 2000" }),
    plan({ area: "Newtown" }),
    plan({ venue_name: "Called off", status: "cancelled" }),
    plan({ venue_name: "Not yet", starts_at: "2026-12-20T08:00:00Z" }),
  ];
  it("counts what happened, most first", () => {
    const got = learn(plans, now);
    expect(got.find((l) => l.key === "place:p1")).toMatchObject({ label: "Ichiran", count: 2 });
    expect(got.filter((l) => l.kind === "area").map((l) => l.label)).toEqual(["Haymarket", "Newtown"]);
    expect(got.find((l) => l.kind === "time")).toMatchObject({ label: "Fri evening", count: 4 });
    expect(got.some((l) => l.label === "Called off" || l.label === "Not yet")).toBe(false);
  });
  it("needs two plans for a usual area", () => {
    expect(learn([plans[1]!], now).some((l) => l.kind === "area")).toBe(false);
  });
  it("leaves out what someone removed", () => {
    expect(learn(plans, now, new Set(["area:newtown"])).some((l) => l.key === "area:newtown")).toBe(false);
  });
});

describe("food", () => {
  it("only takes known labels, once each", () => {
    expect(cleanFood(["Spicy", "Spicy", "Peanut allergy", 3, "Vegan"], FOOD_LIKES)).toEqual(["Spicy", "Vegan"]);
    expect(cleanFood("Spicy", FOOD_LIKES)).toEqual([]);
    expect(cleanFood([...FOOD_DISLIKES], FOOD_DISLIKES)).toHaveLength(8);
  });
  it("has nothing health-related to pick", () => {
    expect([...FOOD_LIKES, ...FOOD_DISLIKES].some((f) => /allerg|intoleran|coeliac|celiac|gluten|nut|dairy|lactose/i.test(f))).toBe(false);
  });
  it("tallies without names", () => {
    expect(tallyFood([["Spicy", "Vegan"], ["Spicy"], []])).toEqual([
      { label: "Spicy", count: 2 },
      { label: "Vegan", count: 1 },
    ]);
  });
});

describe("memoryBrief", () => {
  it("is null with nothing to say", () => {
    expect(memoryBrief([], [], [])).toBeNull();
  });
  it("says what Dibby knows and how to use it", () => {
    const brief = memoryBrief(learn([plan({ area: "Newtown" }), plan({ area: "Newtown", venue_name: "Mary's" })], now), [{ label: "Spicy", count: 2 }], [{ label: "Seafood", count: 1 }])!;
    expect(brief).toContain("Usual areas: Newtown (2 plans)");
    expect(brief).toContain("Places they've been: Mary's");
    expect(brief).toContain("Food some of them avoid: Seafood (1)");
    expect(brief).toContain("Never say who");
    expect(brief).toContain("Never set a day or time");
  });
});
