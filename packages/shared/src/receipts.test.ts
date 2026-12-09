import { describe, expect, it } from "vitest";
import { cleanRead, ReceiptError, splitByItem, unclaimed } from "./receipts";

const items = [
  { id: "i1", name: "Pad thai", cents: 2200 },
  { id: "i2", name: "Green curry", cents: 2400 },
  { id: "i3", name: "Spring rolls", cents: 1000 },
];
const sum = (m: Map<string, number>) => [...m.values()].reduce((n, c) => n + c, 0);

describe("splitting by item", () => {
  it("gives each person what they had, and shares an item between whoever tapped it", () => {
    const out = splitByItem({
      items,
      claims: [
        { item_id: "i1", member_id: "a" },
        { item_id: "i2", member_id: "b" },
        { item_id: "i3", member_id: "a" },
        { item_id: "i3", member_id: "b" },
      ],
      totalCents: 5600,
      seed: "s",
    });
    expect(out.get("a")).toBe(2700);
    expect(out.get("b")).toBe(2900);
  });

  it("shares tax and tip by what each person had, and always adds up", () => {
    const claims = [
      { item_id: "i1", member_id: "a" },
      { item_id: "i2", member_id: "b" },
      { item_id: "i3", member_id: "c" },
    ];
    const out = splitByItem({ items, claims, totalCents: 6160, seed: "s" }); // +10%
    expect(sum(out)).toBe(6160);
    expect(out.get("a")).toBe(2420);
    expect(out.get("b")).toBe(2640);
    expect(out.get("c")).toBe(1100);
  });

  it("takes a discount off in proportion too", () => {
    const claims = [
      { item_id: "i1", member_id: "a" },
      { item_id: "i2", member_id: "b" },
      { item_id: "i3", member_id: "b" },
    ];
    const out = splitByItem({ items, claims, totalCents: 5000, seed: "s" });
    expect(sum(out)).toBe(5000);
    expect(out.get("a")).toBeLessThan(2200);
  });

  it("spreads odd cents with the seed, the same way every time", () => {
    const three = [{ id: "x", name: "Jug", cents: 1000 }];
    const claims = ["a", "b", "c"].map((m) => ({ item_id: "x", member_id: m }));
    const one = splitByItem({ items: three, claims, totalCents: 1000, seed: "q" });
    const two = splitByItem({ items: three, claims, totalCents: 1000, seed: "q" });
    expect(sum(one)).toBe(1000);
    expect([...one.entries()]).toEqual([...two.entries()]);
    expect([...one.values()].sort()).toEqual([333, 333, 334]);
  });

  it("won't split until every item's been tapped", () => {
    const claims = [{ item_id: "i1", member_id: "a" }];
    expect(unclaimed(items, claims).map((i) => i.id)).toEqual(["i2", "i3"]);
    expect(() => splitByItem({ items, claims, totalCents: 5600, seed: "s" })).toThrow(ReceiptError);
    expect(() => splitByItem({ items, claims: [], totalCents: 0, seed: "s" })).toThrow(/total/);
  });
});

describe("reading a receipt", () => {
  it("keeps named items with a price, and folds in quantities", () => {
    const r = cleanRead({
      items: [
        { name: "  Beer ", price: 18, quantity: 2 },
        { name: "Chips", price: "$9.50" },
        { name: "", price: 4 },
        { name: "Mystery", price: "free" },
      ],
      total: "27.50",
    });
    expect(r.items).toEqual([
      { name: "2 × Beer", cents: 1800 },
      { name: "Chips", cents: 950 },
    ]);
    expect(r.totalCents).toBe(2750);
  });

  it("copes with nothing useful", () => {
    expect(cleanRead(null)).toEqual({ items: [], totalCents: null });
    expect(cleanRead({ items: "nope", total: -3 })).toEqual({ items: [], totalCents: null });
  });
});
