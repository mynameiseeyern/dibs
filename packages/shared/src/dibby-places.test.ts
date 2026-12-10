import { describe, expect, it } from "vitest";
import { dibbyPlaceIds, optionByDibby, venueByDibby } from "./dibby-places";

const picks = dibbyPlaceIds([{ places: ["a", "b"] }, { k: "locked", winner: "A" }, null, { places: ["c"], undone: true }, { places: ["d", 7] }]);

describe("picked by Dibby", () => {
  it("collects the places Dibby added, skipping replies that were undone", () => {
    expect([...picks].sort()).toEqual(["a", "b", "d"]);
  });
  it("marks an option Dibby added", () => {
    expect(optionByDibby({ place_id: "a", added_by: null }, picks)).toBe(true);
  });
  it("doesn't mark one a person added, a typed-in place or an undone one", () => {
    expect(optionByDibby({ place_id: "a", added_by: "m1" }, picks)).toBe(false);
    expect(optionByDibby({ place_id: null, added_by: null }, picks)).toBe(false);
    expect(optionByDibby({ place_id: "c", added_by: null }, picks)).toBe(false);
    expect(optionByDibby({ place_id: "z", added_by: null }, picks)).toBe(false);
  });
  it("marks the set place when it's one of Dibby's", () => {
    expect(venueByDibby({ venue_place_id: "b" }, [{ place_id: "b", added_by: null }], picks)).toBe(true);
    expect(venueByDibby({ venue_place_id: "b" }, [], picks)).toBe(true);
    expect(venueByDibby({ venue_place_id: "b" }, [{ place_id: "b", added_by: "m1" }], picks)).toBe(false);
    expect(venueByDibby({ venue_place_id: null }, [], picks)).toBe(false);
    expect(venueByDibby({ venue_place_id: "z" }, [], picks)).toBe(false);
  });
});
