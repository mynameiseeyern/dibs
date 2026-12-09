import { describe, expect, it } from "vitest";
import { clock, dayFit, fitLine, looksFree, mergeSpans, stretch, type BusyEvent } from "./freebusy";

// Sydney is UTC+11 in December.
const at = (hhmm: string, ymd = "2026-12-12") => Date.parse(`${ymd}T${hhmm}:00+11:00`);
const day = { start: at("00:00"), end: at("00:00", "2026-12-13") };
const slot = { start: at("19:00"), end: at("21:00") };
const ev = (from: string, to: string, extra: Partial<BusyEvent> = {}): BusyEvent => ({ start: at(from), end: at(to), allDay: false, ...extra });

describe("clock and stretch", () => {
  it("writes Sydney times short", () => {
    expect(clock(at("19:00"))).toBe("7pm");
    expect(clock(at("09:30"))).toBe("9:30am");
    expect(clock(at("00:00"))).toBe("12am");
  });
  it("shares am/pm when both ends have it", () => {
    expect(stretch({ start: at("18:00"), end: at("20:00") })).toBe("6–8pm");
    expect(stretch({ start: at("11:00"), end: at("14:00") })).toBe("11am–2pm");
  });
});

describe("mergeSpans", () => {
  it("joins overlapping and touching stretches", () => {
    const m = mergeSpans([
      { start: 5, end: 8 },
      { start: 1, end: 3 },
      { start: 3, end: 4 },
      { start: 7, end: 9 },
    ]);
    expect(m).toEqual([
      { start: 1, end: 4 },
      { start: 5, end: 9 },
    ]);
  });
});

describe("dayFit", () => {
  it("is clear with nothing on", () => {
    expect(dayFit([], day, null)).toEqual({ kind: "clear" });
    expect(fitLine(dayFit([], day, null))).toBe("Nothing in your calendar");
  });
  it("lists busy stretches when the plan has no time", () => {
    const fit = dayFit([ev("09:00", "12:00"), ev("11:00", "13:00"), ev("18:00", "20:00")], day, null);
    expect(fitLine(fit)).toBe("Busy 9am–1pm, 6–8pm");
    expect(looksFree(fit)).toBe(false);
  });
  it("flags a clash with the plan's time", () => {
    const fit = dayFit([ev("09:00", "17:00"), ev("18:30", "19:30")], day, slot);
    expect(fit.kind).toBe("clash");
    expect(fitLine(fit)).toBe("Clashes with something 6:30–7:30pm");
  });
  it("says clear at the plan's time when the busy bits are elsewhere", () => {
    const fit = dayFit([ev("09:00", "17:00")], day, slot);
    expect(fitLine(fit)).toBe("Your calendar's clear at 7pm");
    expect(looksFree(fit)).toBe(true);
  });
  it("ignores events marked free and events on other days", () => {
    const other = { start: at("19:00", "2026-12-13"), end: at("21:00", "2026-12-13"), allDay: false };
    expect(dayFit([ev("19:00", "20:00", { free: true }), other], day, slot)).toEqual({ kind: "free-at", at: slot.start });
  });
  it("only notes an all-day event, it doesn't call it busy", () => {
    const allDay = { start: day.start, end: day.end, allDay: true };
    expect(fitLine(dayFit([allDay], day, null))).toBe("Something on all day");
  });
  it("clips events that run past midnight", () => {
    const late = { start: at("22:00"), end: at("02:00", "2026-12-13"), allDay: false };
    expect(fitLine(dayFit([late], day, null))).toBe("Busy 10pm–12am");
  });
  it("shows two stretches and counts the rest", () => {
    const fit = dayFit([ev("08:00", "09:00"), ev("10:00", "11:00"), ev("13:00", "14:00"), ev("16:00", "17:00")], day, null);
    expect(fitLine(fit)).toBe("Busy 8–9am, 10–11am +2 more");
  });
});
