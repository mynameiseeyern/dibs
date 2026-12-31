import { describe, expect, it } from "vitest";
import { asksHowLong, durationLabel, endClock, endsAt, minsBetween, readDuration, timeRange } from "./duration";
import { planOver, planScene } from "./scenes";
import { planCards } from "./plan-cards";

const at = "2027-01-08T08:00:00Z"; // Fri 7pm Sydney

describe("duration", () => {
  it("reads minutes, blank as none, and refuses the rest", () => {
    expect([90, "90", null, "", undefined].map(readDuration)).toEqual([90, 90, null, null, null]);
    expect([0, -60, 1441, 1.5, "abc", {}, true].map(readDuration)).toEqual(Array(7).fill(undefined));
  });
  it("says how long", () => {
    expect([45, 60, 90, 120, 100].map(durationLabel)).toEqual(["45 min", "1 hour", "1.5 hours", "2 hours", "1 hr 40 min"]);
  });
  it("goes past midnight", () => {
    expect(minsBetween("22:00", "01:00")).toBe(180);
    expect(endClock("22:00", 180)).toBe("01:00");
    expect(timeRange("2027-01-08T11:00:00Z", 180)).toBe("10:00 pm – 1:00 am");
  });
  it("shows the range once there's a start and an end", () => {
    expect(timeRange(at, 120)).toBe("7:00 – 9:00 pm");
    expect(timeRange(at, null)).toBeNull();
    expect(timeRange(null, 120)).toBeNull();
    expect(endsAt(at, 60)).toBe(Date.parse("2027-01-08T09:00:00Z"));
  });
  it("only asks for sport and games up front", () => {
    expect(["Sport", "games", "Food", null].map(asksHowLong)).toEqual([true, true, false, false]);
  });
  it("is over when it ends, or six hours in without an end time", () => {
    const t = (iso: string) => Date.parse(iso);
    expect(planOver(at, t("2027-01-08T09:59:00Z"), 120)).toBe(false);
    expect(planOver(at, t("2027-01-08T10:00:00Z"), 120)).toBe(true);
    expect(planOver(at, t("2027-01-08T10:00:00Z"))).toBe(false);
    expect(planOver(at, t("2027-01-08T15:00:00Z"), 600)).toBe(false);
    expect(planScene({ category: "Sport", title: "Footy", starts_at: at, duration_mins: 120, going: 3 }, t("2027-01-08T10:00:00Z")).over).toBe(true);
  });
  it("goes on the When card, then asks how it was", () => {
    const facts = { status: "locked" as const, starts_at: at, duration_mins: 120, place: "Court 2", area: null, address: null, directions: false, options: [], can_vote: true, voters: 0, voter_total: 1, names: ["Ee"], going: 1, capacity: null, waiting: 0, bill: null };
    expect(planCards(facts, Date.parse("2027-01-08T00:00:00Z")).lit.big).toBe("7:00 – 9:00 pm");
    expect(planCards(facts, Date.parse("2027-01-08T10:30:00Z")).lit.big).toBe("How was it?");
  });
});
