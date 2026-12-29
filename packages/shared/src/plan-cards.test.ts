import { describe, expect, it } from "vitest";
import { planCards, spots, type PlanCardFacts } from "./plan-cards";

const NOW = Date.parse("2026-12-28T00:00:00Z"); // Mon 28 Dec, 11am Sydney
const base: PlanCardFacts = {
  status: "locked", starts_at: "2027-01-08T08:00:00Z", place: "Din Tai Fung", area: "Haymarket", address: null, directions: true,
  options: [], can_vote: true, voters: 0, voter_total: 5, names: ["Sam", "Priya", "Ee", "Louis", "Mia"], going: 5, capacity: 6, waiting: 0, bill: null,
};
const opts = (...v: [string, number, boolean][]) => v.map(([label, votes, mine]) => ({ label, votes, mine }));
const voting = { ...base, status: "voting" as const, place: null, directions: false };

describe("planCards", () => {
  it("lights When once it's locked in", () => {
    const { lit, rest } = planCards(base, NOW);
    expect(lit).toMatchObject({ kind: "when", label: "Locked in for", lines: ["Friday", "8 January"], metric: "Days to go", num: "11" });
    expect(lit.big.replace(/\s/g, " ")).toBe("7:00 pm");
    expect(rest.map((c) => c.kind)).toEqual(["where", "who"]);
    expect(rest[0]).toMatchObject({ big: "Din Tai Fung", lines: ["Haymarket"], metric: "Directions", arrow: true });
    expect(rest[1]).toMatchObject({ big: "5 going", lines: ["Sam", "Priya", "Ee", "+2 more"], metric: "Spot left", num: "1" });
  });
  it("counts tomorrow, today and starting soon, and stops once it's started", () => {
    const at = (iso: string) => planCards({ ...base, starts_at: iso }, NOW).lit;
    expect(at("2026-12-29T08:00:00Z")).toMatchObject({ metric: "Day to go", num: "1" });
    expect(at("2026-12-28T08:00:00Z")).toMatchObject({ metric: "Hours to go", num: "8" });
    expect(at("2026-12-28T00:30:00Z")).toMatchObject({ metric: "Starting", num: "Soon" });
    expect(at("2026-12-27T23:00:00Z")).toMatchObject({ label: "Started at", metric: "On", num: "Now" });
  });
  it("lights Where while voting, and asks for your vote", () => {
    const { lit, rest } = planCards({ ...voting, voters: 3, options: opts(["Mr Wong", 0, false], ["Din Tai Fung", 2, false]) }, NOW);
    expect(lit).toMatchObject({ kind: "where", big: "Vote now", lines: ["Din Tai Fung", "Mr Wong"], metric: "Voted", num: "3 of 5" });
    expect(rest.map((c) => c.kind)).toEqual(["when", "who"]);
  });
  it("says when the vote closes, and only calls it locked in once it is", () => {
    const { lit, rest } = planCards({ ...voting, closes: "Thu 7pm", options: opts(["A", 0, false]) }, NOW);
    expect(lit.label).toBe("Where · closes Thu 7pm");
    expect(rest[0]!.label).toBe("When");
    expect(planCards({ ...voting, options: opts(["A", 0, false]) }, NOW).lit.label).toBe("Where");
    expect(planCards({ ...base, status: "voting" }, NOW).lit.label).toBe("When");
    expect(planCards({ ...base, starts_at: null }, NOW).lit).toMatchObject({ label: "When", big: "TBA" });
  });
  it("says who went once it's been, with no spots left", () => {
    expect(planCards({ ...base, starts_at: "2026-12-26T08:00:00Z" }, NOW).rest[1]).toMatchObject({ big: "5 went", metric: null });
  });
  it("shows who's ahead, or a tie, once you've voted", () => {
    expect(planCards({ ...voting, options: opts(["A", 1, false], ["B", 2, true]) }, NOW).lit).toMatchObject({ big: "B", lines: ["Ahead so far"] });
    expect(planCards({ ...voting, options: opts(["A", 1, false], ["B", 1, true]) }, NOW).lit).toMatchObject({ big: "It's a tie", lines: ["A", "B"] });
  });
  it("never tells someone who can't vote to vote", () => {
    expect(planCards({ ...voting, can_vote: false, options: opts(["A", 0, false]) }, NOW).lit.big).toBe("Up for a vote");
    expect(planCards({ ...voting, can_vote: false }, NOW).lit.big).toBe("TBA");
  });
  it("lights When if the place is set but voting's still on for the day", () => {
    expect(planCards({ ...base, status: "voting", starts_at: null }, NOW).lit).toMatchObject({ kind: "when", big: "TBA" });
  });
  it("says full, and who's waiting", () => {
    const who = (f: Partial<PlanCardFacts>) => planCards({ ...base, ...f }, NOW).rest[1];
    expect(who({ going: 6 })).toMatchObject({ metric: "Spots", num: "Full" });
    expect(who({ going: 6, waiting: 2 })).toMatchObject({ metric: "Waiting", num: "2" });
    expect([{ going: 6 }, { going: 6, waiting: 2 }, { going: 5 }, { capacity: null }].map((f) => spots(who(f)!))).toEqual(["Full", "2 waiting", "1 spot left", null]);
    expect(who({ capacity: null })).toMatchObject({ metric: null, num: null });
  });
  it("lights the bill afterwards only while money's open for you", () => {
    const wrapped = { ...base, status: "wrapped" as const };
    expect(planCards({ ...wrapped, bill: { mine: "$24.50", to_me: null, settled: 2, total: 4 } }, NOW).lit).toMatchObject({ kind: "bill", big: "You owe $24.50", num: "2 of 4" });
    expect(planCards({ ...wrapped, bill: { mine: null, to_me: "$60", settled: 2, total: 4 } }, NOW).lit).toMatchObject({ kind: "bill", big: "$60" });
    const square = planCards({ ...wrapped, bill: { mine: null, to_me: null, settled: 4, total: 4 } }, NOW);
    expect(square.lit).toMatchObject({ kind: "when", num: null });
    expect(square.rest[1]?.big).toBe("5 came");
  });
});
