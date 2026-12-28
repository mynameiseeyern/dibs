import { describe, expect, it } from "vitest";
import { PLAN_CATEGORIES } from "./plans";
import { planCards } from "./plan-cards";
import { POSES, sceneArt, type ScenePaint, type ScenePaints } from "./scene-art";
import { matchScene, planOver, planScene, SCENES, skyAt } from "./scenes";

const paints = new Proxy({} as ScenePaints, { get: (_, k: ScenePaint) => `paint-${k}` });

describe("matchScene", () => {
  it("gives every preset kind its own scene", () => {
    const got = PLAN_CATEGORIES.map((c) => matchScene(c.label, "Friday"));
    expect(new Set(got).size).toBe(PLAN_CATEGORIES.length);
    expect(got).not.toContain("town");
  });
  it("reads a made-up kind, then the title", () => {
    expect(matchScene("Camping", "Long weekend")).toBe("trip");
    expect(matchScene(null, "Sam's birthday")).toBe("social");
    expect(matchScene("Social", "Beach day")).toBe("beach");
    expect(matchScene("Social", "Friday")).toBe("social");
    expect(matchScene("Event", "Dumplings after")).toBe("event");
  });
  it("lets a preset kind win over the title", () => expect(matchScene("Food", "Dinner before the gig")).toBe("food"));
  it("falls back to the rooftops, and only reads whole words", () => {
    expect(matchScene(null, "Catch up")).toBe("town");
    expect(matchScene("constructor", "Barbara's showcase")).toBe("town");
  });
});

it("follows the hour in Sydney", () => {
  // Sydney is UTC+11 in January.
  expect(["2027-01-08T19:00:00Z", "2027-01-09T01:00:00Z", "2027-01-09T06:00:00Z", "2027-01-09T09:00:00Z", "2027-01-09T12:00:00Z"].map(skyAt)).toEqual(["early", "day", "arvo", "evening", "night"]);
  expect(skyAt("2027-01-08T13:00:00Z")).toBe("day"); // midnight: a whole day
  expect(skyAt(null)).toBe("day");
});

describe("planOver", () => {
  const at = "2027-01-09T08:00:00Z";
  it("waits six hours, or a day when there's no time", () => {
    expect(planOver(at, Date.parse("2027-01-09T13:59:00Z"))).toBe(false);
    expect(planOver(at, Date.parse("2027-01-09T14:00:00Z"))).toBe(true);
    expect(planOver("2027-01-08T13:00:00Z", Date.parse("2027-01-09T12:00:00Z"))).toBe(false);
    expect(planOver(null)).toBe(false);
  });
  it("asks how it was instead of saying when", () => {
    const f = { status: "locked" as const, starts_at: at, place: "Bondi", area: null, address: null, directions: false, options: [], can_vote: true, voters: 0, voter_total: 2, names: [], going: 2, capacity: null, waiting: 0, bill: null };
    expect(planCards(f, Date.parse("2027-01-12T00:00:00Z")).lit).toMatchObject({ label: "That was Saturday", big: "How was it?", lines: ["9 January"], metric: null });
  });
});

describe("planScene", () => {
  const base = { category: "Food", title: "Dinner", starts_at: "2027-01-09T08:00:00Z", going: 4 };
  const before = Date.parse("2027-01-01T00:00:00Z");
  it("uses the host's pick, and ignores one it doesn't know", () => {
    expect(planScene({ ...base, scene: "beach" }, before).id).toBe("beach");
    expect(planScene({ ...base, scene: "moon" }, before).id).toBe("food");
  });
  it("sleeps on the rooftops afterwards", () => expect(planScene({ ...base, scene: "beach", wrapped: true }, before)).toEqual({ id: "town", sky: "night", going: 1, over: true }));
});

describe("sceneArt", () => {
  const skies = ["early", "day", "arvo", "evening", "night"] as const;
  it("draws every scene at every hour for any number of people", () => {
    for (const { id } of SCENES)
      for (const sky of skies)
        for (const going of [0, 1, 6, 40]) {
          const a = sceneArt({ id, sky, going, over: false }, paints);
          expect(a.back + a.front).not.toMatch(/undefined|NaN|class=|style=/);
          expect(POSES[a.dibby.pose]).toBeGreaterThan(0);
          expect(a.dibby.x + a.dibby.w).toBeLessThanOrEqual(358);
        }
  });
  it("adds one thing per person, up to what fits", () => {
    for (const { id } of SCENES) {
      const ones = (going: number) => {
        const a = sceneArt({ id, sky: "day", going, over: false }, paints, { pop: true });
        return (a.back + a.front).split("scene-one").length - 1;
      };
      expect([ones(0), ones(1), ones(5)]).toEqual([0, 1, 5]);
      expect(ones(40)).toBeGreaterThanOrEqual(6);
    }
  });
});
