import { describe, expect, it } from "vitest";
import { dueForNext, isRepeatEvery, isRepeatMode, nextLocal, repeatLabel } from "./repeats";

describe("repeating crew plans", () => {
  it("keeps the wall-clock time a week or a fortnight on", () => {
    expect(nextLocal("2026-12-08T19:00", "week")).toBe("2026-12-15T19:00");
    expect(nextLocal("2026-12-29T19:00", "week")).toBe("2027-01-05T19:00");
    expect(nextLocal("2027-03-30T18:30", "fortnight")).toBe("2027-04-13T18:30");
  });

  it("keeps the day of the month, or the last day if the month's shorter", () => {
    expect(nextLocal("2026-12-15T19:00", "month")).toBe("2027-01-15T19:00");
    expect(nextLocal("2027-01-31T19:00", "month")).toBe("2027-02-28T19:00");
    expect(nextLocal("2028-01-31T19:00", "month")).toBe("2028-02-29T19:00");
  });

  it("makes the next one once the current one's started", () => {
    const start = "2026-12-08T08:00:00Z";
    expect(dueForNext(start, Date.parse("2026-12-08T07:59:00Z"))).toBe(false);
    expect(dueForNext(start, Date.parse("2026-12-08T08:00:00Z"))).toBe(true);
  });

  it("reads its own words", () => {
    expect(repeatLabel("same", "fortnight")).toBe("Every 2 weeks, same spot");
    expect(isRepeatMode("vote")).toBe(true);
    expect(isRepeatMode("daily")).toBe(false);
    expect(isRepeatEvery("month")).toBe(true);
  });
});
