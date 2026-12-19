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

import { claimBlock, cleanField, cleanTicketsLink, fieldsShown, kindChange, kitStateFor, seesPrivateNote } from "./plan-kits";

describe("kit state and fields", () => {
  it("a new plan gets its kind's features", () => {
    expect(kitStateFor("Social").features_on).toEqual(["bring_list", "private_details"]);
    expect(kitStateFor("Pottery").features_on).toEqual([]);
  });
  it("tickets links are https only", () => {
    expect(cleanTicketsLink("moshtix.com.au/v2/event/123")).toBe("https://moshtix.com.au/v2/event/123");
    expect(cleanTicketsLink("http://example.com")).toBeNull();
    expect(cleanTicketsLink("javascript:alert(1)")).toBeNull();
    expect(cleanTicketsLink("not a link")).toBeNull();
    expect(cleanField("tickets", "ftp://x.com")).toHaveProperty("error");
    expect(cleanField("dress_code", "  all   black ")).toEqual({ value: "all black" });
    expect(cleanField("dress_code", "   ")).toEqual({ value: null });
  });
  it("Edit plan offers the kind's fields plus anything already filled", () => {
    expect(fieldsShown("Run", {})).toEqual(["meeting_point", "distance", "pace"]);
    expect(fieldsShown("Coffee", { dress_code: "smart" })).toEqual(["dress_code"]);
  });
});

describe("private note", () => {
  it("only people going and hosts", () => {
    expect(seesPrivateNote({ rsvp: "in", waitlisted: false, role: "guest" })).toBe(true);
    expect(seesPrivateNote({ rsvp: "in", waitlisted: true, role: "guest" })).toBe(false);
    expect(seesPrivateNote({ rsvp: "maybe", waitlisted: false, role: "guest" })).toBe(false);
    expect(seesPrivateNote({ rsvp: "out", waitlisted: false, role: "organiser" })).toBe(true);
    expect(seesPrivateNote(null)).toBe(false);
  });
});

describe("changing the kind", () => {
  const labels = { chat: "Group chat", bills: "Bills", recap: "Recap", photos: "Upload pics" };
  it("turns on what the new kit has, never off", () => {
    const r = kindChange({ extrasOff: ["chat", "bills", "recap"], featuresOn: [] }, "Social", labels);
    expect(r.extrasOff).toEqual([]);
    expect(r.featuresOn).toEqual(["bring_list", "private_details"]);
    expect(r.turnedOn).toEqual(["Group chat", "Bills", "Recap", "Bring list", "Private details"]);
  });
  it("moving to a sparser kind leaves things on", () => {
    const r = kindChange({ extrasOff: [], featuresOn: ["bring_list"] }, "Coffee", labels);
    expect(r).toEqual({ extrasOff: [], featuresOn: ["bring_list"], turnedOn: [] });
  });
  it("keeps what the new kit also has off", () => {
    expect(kindChange({ extrasOff: ["bills", "photos"], featuresOn: [] }, "Run", labels).extrasOff).toEqual(["bills"]);
  });
});

describe("calling dibs", () => {
  const going = { id: "a", rsvp: "in", waitlisted: false, role: "guest" };
  it("people going can claim a free item", () => {
    expect(claimBlock({ me: going, item: { claimed_by: null }, claim: true })).toBeNull();
  });
  it("not someone else's", () => {
    expect(claimBlock({ me: going, item: { claimed_by: "b" }, claim: true })).toBe("taken");
    expect(claimBlock({ me: going, item: { claimed_by: "b" }, claim: false })).toBe("not-yours");
  });
  it("a host can drop anyone's", () => {
    expect(claimBlock({ me: { ...going, role: "cohost" }, item: { claimed_by: "b" }, claim: false })).toBeNull();
  });
  it("maybes and the waitlist can't", () => {
    expect(claimBlock({ me: { ...going, rsvp: "maybe" }, item: { claimed_by: null }, claim: true })).toBe("not-going");
    expect(claimBlock({ me: { ...going, waitlisted: true }, item: { claimed_by: null }, claim: true })).toBe("not-going");
  });
});
