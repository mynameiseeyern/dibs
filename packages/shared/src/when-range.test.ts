import { describe, expect, it } from "vitest";
import { checkRange, outNote, rangeDays, rangeEnd, rankRange } from "./when-range";

const names: Record<string, string> = { a: "Ana", b: "Ben", c: "Cy", d: "Di" };
const first = (id: string) => names[id] ?? "Someone";
const today = "2026-12-10";

describe("date range", () => {
  it("lists every day, both ends included", () => {
    expect(rangeDays("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(rangeDays("2026-12-12", "2026-12-11")).toEqual([]);
    expect(rangeEnd("2026-12-10", 14)).toBe("2026-12-23");
  });

  it("takes two days to three weeks, starting today or later", () => {
    expect(checkRange("2026-12-10", "2026-12-23", today)).toBeNull();
    expect(checkRange("2026-12-10", "2026-12-30", today)).toBeNull();
    expect(checkRange("2026-12-10", "2026-12-31", today)).toMatch(/3 weeks/);
    expect(checkRange("2026-12-09", "2026-12-20", today)).toMatch(/already started/);
    expect(checkRange("2026-12-12", "2026-12-11", today)).toMatch(/after it starts/);
    expect(checkRange("2026-12-12", "2026-12-12", today)).toMatch(/two days/);
    expect(checkRange("nope", "2026-12-12", today)).toBe("Pick the days.");
  });
});

describe("ranking a range", () => {
  const days = rangeDays("2026-12-10", "2026-12-14");
  const counted = new Set(["a", "b", "c"]);

  it("has no best days until someone answers", () => {
    const r = rankRange(days, [], counted, first, today);
    expect(r.best).toEqual([]);
    expect(r.waiting).toEqual(["a", "b", "c"]);
  });

  it("puts the days with the fewest out first, earliest on a tie", () => {
    const r = rankRange(
      days,
      [
        { member_id: "a", crossed: ["2026-12-10", "2026-12-11"] },
        { member_id: "b", crossed: ["2026-12-10"] },
        { member_id: "c", crossed: ["2026-12-12"] },
      ],
      counted,
      first,
      today
    );
    expect(r.best.map((b) => b.day)).toEqual(["2026-12-13", "2026-12-14", "2026-12-11"]);
    expect(r.best[0]!.note).toBe("Everyone can make it");
    expect(r.best[2]!.note).toBe("Everyone but Ana");
  });

  it("doesn't let one person who's out every day sink it", () => {
    const r = rankRange(days, [{ member_id: "a", crossed: days }, { member_id: "b", crossed: [] }, { member_id: "c", crossed: ["2026-12-10"] }], counted, first, today);
    expect(r.best[0]).toMatchObject({ day: "2026-12-11", note: "Everyone but Ana" });
  });

  it("only counts people who can take part, and says so far while some haven't answered", () => {
    const r = rankRange(days, [{ member_id: "a", crossed: [] }, { member_id: "d", crossed: days }], counted, first, today);
    expect(r.answered).toEqual(["a"]);
    expect(r.waiting).toEqual(["b", "c"]);
    expect(r.best[0]!.note).toBe("Everyone who's answered can make it");
    expect(r.rows.every((row) => row.out.length === 0)).toBe(true);
  });

  it("drops days that have been", () => {
    expect(rankRange(days, [], counted, first, "2026-12-13").rows.map((r) => r.day)).toEqual(["2026-12-13", "2026-12-14"]);
  });

  it("names up to two people out", () => {
    expect(outNote(["a", "b"], 0, first)).toBe("Ana and Ben are out");
    expect(outNote(["a", "b", "c"], 1, first)).toBe("3 are out so far");
    expect(outNote(["d"], 2, first)).toBe("Everyone but Di so far");
  });
});
