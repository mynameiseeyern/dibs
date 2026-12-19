import { describe, expect, it } from "vitest";
import { REMOVED_PATCH, isGone, removeBlock } from "./remove-member";
import type { PlanMember } from "./types";

const member = (id: string, o: Partial<PlanMember> = {}): PlanMember => ({
  id,
  plan_id: "p",
  user_id: null,
  guest_id: `g-${id}`,
  role: "guest",
  display_name: "Sang Woo",
  colour: "violet" as PlanMember["colour"],
  rsvp: "in",
  plus_one: false,
  plus_one_name: null,
  waitlisted: false,
  waitlisted_at: null,
  attended: null,
  dibby_muted: false,
  chat_seen_at: null,
  joined_at: "2026-11-01T00:00:00Z",
  ...o,
});

const me = member("me", { role: "organiser", user_id: "u-me", guest_id: null });

describe("removeBlock", () => {
  it("lets the organiser take a guest or an account off", () => {
    expect(removeBlock({ them: member("a"), me, onBill: false })).toBeNull();
    expect(removeBlock({ them: member("b", { user_id: "u-b", guest_id: null, role: "cohost" }), me, onBill: false })).toBeNull();
  });
  it("never yourself or the organiser", () => {
    expect(removeBlock({ them: me, me, onBill: false })).toBe("self");
    expect(removeBlock({ them: member("o", { role: "organiser" }), me, onBill: false })).toBe("organiser");
  });
  it("not a spot that's already nobody's", () => {
    expect(removeBlock({ them: member("x", { guest_id: null }), me, onBill: false })).toBe("former");
  });
  it("not someone on a bill", () => {
    expect(removeBlock({ them: member("a"), me, onBill: true })).toBe("bill");
  });
});

describe("isGone", () => {
  it("a removed spot is gone", () => {
    expect(isGone({ ...member("a"), ...REMOVED_PATCH })).toBe(true);
  });
  it("someone who just can't go isn't", () => {
    expect(isGone(member("a", { rsvp: "out" }))).toBe(false);
  });
  it("someone who came last minute isn't", () => {
    expect(isGone(member("w", { guest_id: null, rsvp: "in", attended: true }))).toBe(false);
  });
});
