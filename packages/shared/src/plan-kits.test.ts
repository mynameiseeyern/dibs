import { describe, expect, it } from "vitest";
import { PLAIN_KIT, kitExtrasOff, kitFor } from "./plan-kits";
import { PLAN_CATEGORIES, PLAN_EXTRAS, cleanCategory } from "./plans";

describe("plan kits", () => {
  it("every preset kind has its own kit", () => {
    for (const c of PLAN_CATEGORIES) expect(kitFor(c.label), c.label).not.toBe(PLAIN_KIT);
  });

  it("only ever turns off real extras", () => {
    const ids = new Set<string>(PLAN_EXTRAS.map((e) => e.id));
    for (const c of [...PLAN_CATEGORIES.map((c) => c.label), "Event"]) {
      for (const x of kitFor(c).extrasOff) expect(ids.has(x), `${c}: ${x}`).toBe(true);
    }
  });

  it("custom kinds and no kind get everything on", () => {
    expect(kitExtrasOff("Pottery")).toEqual([]);
    expect(kitExtrasOff(null)).toEqual([]);
    expect(kitExtrasOff(undefined)).toEqual([]);
  });

  it("goes by the cleaned label, whatever case it was typed in", () => {
    expect(kitExtrasOff(cleanCategory("clubbing"))).toEqual(["bills"]);
  });

  it("coffee keeps it to the place and time", () => {
    expect(kitExtrasOff("Coffee").sort()).toEqual(["bills", "chat", "recap"]);
  });

  it("hands back a copy, so storing it can't change the kit", () => {
    const off = kitExtrasOff("Run");
    off.push("photos");
    expect(kitExtrasOff("Run")).toEqual(["bills"]);
  });
});
