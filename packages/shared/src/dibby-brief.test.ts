import { describe, expect, it } from "vitest";
import { briefAsk, briefFor, emptyAskError, suits } from "./dibby-brief";
import { PLAN_CATEGORIES } from "./plans";

describe("briefFor", () => {
  it("has a brief for every kind, with chips that don't clash", () => {
    for (const { label } of PLAN_CATEGORIES) {
      const b = briefFor(label);
      expect(b.find, label).toBeTruthy();
      const ids = b.choices?.map((x) => x.id) ?? [];
      expect(new Set(ids).size, label).toBe(ids.length);
    }
  });
  it("asks about walks for a walk, not price or food", () => {
    const b = briefFor("Walk");
    expect(b.question).toBe("What kind of walk?");
    expect(b.choices).not.toBeNull();
    expect(b.ideas.join(" ")).not.toMatch(/dumpling|ramen|taco/i);
    expect(emptyAskError("Walk")).not.toMatch(/dumpling/i);
  });
  it("keeps price chips for food and for no kind", () => {
    expect(briefFor("Food").choices).toBeNull();
    expect(briefFor(null).choices).toBeNull();
    expect(briefFor(null).find).toBeNull();
  });
  it("reads a made-up kind", () => {
    expect(briefFor("Bushwalk")).toBe(briefFor("Walk"));
    expect(briefFor("Hiking")).toBe(briefFor("walk"));
    expect(briefFor("Pottery").find).toContain("Pottery");
    expect(briefFor("Trunk show").outdoors).toBe(false);
  });
});

describe("briefAsk", () => {
  const walk = briefFor("Walk");
  it("puts what's typed and the choice together", () => {
    expect(briefAsk(walk, "", "coastal")).toBe("A coastal walk");
    expect(briefAsk(walk, " near Coogee ", "coastal")).toBe("Near Coogee, a coastal walk");
    expect(briefAsk(walk, "", null)).toBe("");
  });
  it("drops a choice left over from another kind", () => {
    expect(briefAsk(briefFor("Coffee"), "", "coastal")).toBe("");
    expect(briefAsk(briefFor("Food"), "ramen", "coastal")).toBe("Ramen");
  });
});

describe("suits", () => {
  it("keeps cafes, shops and hotels off a walk", () => {
    for (const t of ["cafe", "coffee_shop", "seafood_restaurant", "sporting_goods_store", "hotel", "bar", "tour_agency"]) expect(suits("Walk", "coastal walking track", t), t).toBe(false);
    for (const t of ["hiking_area", "park", "national_park", "beach", "tourist_attraction", null]) expect(suits("Walk", "coastal walking track", t), String(t)).toBe(true);
  });
  it("lets them in when that's what was asked for", () => {
    expect(suits("Walk", "cafe near a walking track", "cafe")).toBe(true);
  });
  it("leaves other kinds alone", () => {
    expect(suits("Food", "dumplings", "chinese_restaurant")).toBe(true);
    expect(suits(null, "anything", "hotel")).toBe(true);
  });
});
