import { describe, expect, it } from "vitest";
import { isPlanType, spinAllowed, switchPatch, typeDefaults } from "./plan-types";

describe("plan types", () => {
  it("knows its types", () => {
    expect(isPlanType("hosted")).toBe(true);
    expect(isPlanType("party")).toBe(false);
  });
  it("sets defaults by who it's for", () => {
    expect(typeDefaults("one_on_one")).toMatchObject({ capacity: 2, plus_ones: false });
    expect(typeDefaults("group")).toMatchObject({ capacity: null, plus_ones: true, spin: true });
    expect(typeDefaults("hosted")).toMatchObject({ plus_ones: true, spin: false, where: "place" });
  });
  it("only hosted plans turn off the wheel; old plans are groups", () => {
    expect(spinAllowed("hosted")).toBe(false);
    expect(spinAllowed("one_on_one")).toBe(true);
    expect(spinAllowed(null)).toBe(true);
  });
  it("never bumps people already going when switching to one-on-one", () => {
    expect(switchPatch("one_on_one", 1)).toEqual({ capacity: 2, plus_ones: false });
    expect(switchPatch("one_on_one", 4)).toEqual({ capacity: 4, plus_ones: false });
    expect(switchPatch("hosted", 4)).toEqual({ plus_ones: true });
    expect(switchPatch("group", 2, "one_on_one", 2)).toEqual({ capacity: null, plus_ones: true });
    expect(switchPatch("group", 2, "one_on_one", 6)).toEqual({ plus_ones: true });
  });
});
