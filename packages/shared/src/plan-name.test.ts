import { describe, expect, it } from "vitest";
import { planName, renamed } from "./plan-name";

// Sydney is UTC+11 in January.
const at = (sydneyHour: number) => new Date(Date.UTC(2027, 0, 9, sydneyHour - 11)).toISOString();

describe("planName", () => {
  it("uses the kind, and the place once there's one", () => {
    expect(planName({ category: "Drinks" })).toBe("Drinks");
    expect(planName({ category: "Drinks", venue_name: "The Bank" })).toBe("Drinks at The Bank");
    expect(planName({ category: "Pottery", venue_name: "Clay Sydney" })).toBe("Pottery at Clay Sydney");
  });
  it("names food for the meal", () => {
    expect([8, 12, 15, 19, 23].map((h) => planName({ category: "Food", starts_at: at(h) }))).toEqual(["Breakfast", "Lunch", "Bite to eat", "Dinner", "Bite to eat"]);
    expect(planName({ category: "Food" })).toBe("Bite to eat");
    expect(planName({ category: "Food", starts_at: "2027-01-08T13:00:00Z" })).toBe("Bite to eat"); // midnight: a whole day
  });
  it("always has something, even with nothing to go on", () => {
    expect(planName({})).toBe("Hang");
    expect(planName({ category: "Social", venue_name: "Bondi Beach" })).toBe("Hang at Bondi Beach");
  });
  it("leaves a place off if it won't fit", () => expect(planName({ category: "Run", venue_name: "x".repeat(90) })).toBe("Run"));
});

describe("renamed", () => {
  const plan = { title: "Dinner at Mr Wong", category: "Food", starts_at: at(19), venue_name: "Mr Wong" };
  it("keeps a made-up name true when things change", () => {
    expect(renamed(plan, { venue_name: "Totti's" })).toEqual({ title: "Dinner at Totti's" });
    expect(renamed(plan, { starts_at: at(12) })).toEqual({ title: "Lunch at Mr Wong" });
    expect(renamed(plan, { venue_name: null })).toEqual({ title: "Dinner" });
    expect(renamed(plan, { category: "Drinks" })).toEqual({ title: "Drinks at Mr Wong" });
    expect(renamed(plan, { starts_at: at(20) })).toEqual({});
  });
  it("never touches a name someone typed", () => expect(renamed({ ...plan, title: "Sam's farewell" }, { venue_name: "Totti's" })).toEqual({}));
  it("doesn't add the place when a vote locks", () => expect(renamed({ ...plan, title: "Dinner", venue_name: null }, { venue_name: "Totti's" })).toEqual({}));
});
