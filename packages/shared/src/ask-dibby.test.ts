import { describe, expect, it } from "vitest";
import { askText, asksFor, canAct, canAsk, logLine } from "./ask-dibby";

describe("Ask Dibby", () => {
  it("offers what fits where the plan's at", () => {
    expect(asksFor({ status: "voting", options: 0, room: true })).toEqual(["spots", "catch_up"]);
    expect(asksFor({ status: "voting", options: 3, room: true })).toEqual(["pick", "spots", "catch_up"]);
    expect(asksFor({ status: "voting", options: 8, room: false })).toEqual(["pick", "catch_up"]);
    expect(asksFor({ status: "locked", options: 3, room: true })).toEqual(["catch_up"]);
    expect(asksFor({ status: "cancelled", options: 3, room: true })).toEqual([]);
  });
  it("has something for every stage once the client can show it (ARV-166)", () => {
    expect(asksFor({ status: "voting", options: 0, room: true, v2: true })).toEqual(["spots", "catch_up", "share"]);
    expect(asksFor({ status: "voting", options: 3, room: true, v2: true })).toEqual(["pick", "spots", "catch_up", "share"]);
    expect(asksFor({ status: "locked", options: 3, room: true, v2: true })).toEqual(["know", "share", "catch_up"]);
    expect(asksFor({ status: "wrapped", options: 3, room: true, v2: true })).toEqual(["catch_up"]);
    expect(asksFor({ status: "cancelled", options: 3, room: true, v2: true })).toEqual([]);
  });
  it("never offers old app versions a request they can't draw", () => {
    for (const status of ["voting", "locked", "wrapped"] as const) {
      expect(asksFor({ status, options: 3, room: true }).every((k) => ["spots", "pick", "catch_up"].includes(k))).toBe(true);
    }
  });
  it("lets people taking part with an account ask", () => {
    expect(canAsk({ access: "full", hasAccount: true })).toBe(true);
    expect(canAsk({ access: "full", hasAccount: false })).toBe(false);
    expect(canAsk({ access: "read", hasAccount: true })).toBe(false);
    expect(canAsk(null)).toBe(false);
  });
  it("keeps locking to hosts", () => {
    expect(canAct("lock", { access: "full", host: false })).toBe(false);
    expect(canAct("lock", { access: "full", host: true })).toBe(true);
    expect(canAct("add_spots", { access: "full", host: false })).toBe(true);
    expect(canAct("vote", { access: "read", host: true })).toBe(false);
  });
  it("builds the ask from the request, what they typed and the chips", () => {
    expect(askText("spots", "")).toBe("more places");
    expect(askText("spots", "  ramen  ", ["cheaper", "again"])).toBe("ramen, cheaper");
    expect(askText("pick", "")).toBe("pick one for us");
  });
  it("logs what Dibby did and who asked", () => {
    expect(logLine({ kind: "added", names: ["A", "B", "C"] }, "Mia Chen")).toBe("Dibby added A, B and C to the vote · asked by Mia");
    expect(logLine({ kind: "added", names: ["A"] }, "Mia")).toBe("Dibby added A to the vote · asked by Mia");
    expect(logLine({ kind: "locked", name: "A" }, "Josh")).toBe("Dibby picked A and it's locked in · asked by Josh");
  });
});

import { askLog, withoutTag } from "./ask-dibby";

describe("Ask Dibby's log", () => {
  it("takes @dibby off a chat message", () => {
    expect(withoutTag("@dibby cheap ramen near Central")).toBe("cheap ramen near Central");
    expect(withoutTag("hey @Dibby, pick one")).toBe("hey pick one");
  });
  it("lists only Dibby's ask lines, newest first", () => {
    const log = askLog([
      { id: "1", kind: "dibby", body: "Dibby added A to the vote · asked by Mia", template: { k: "ask", places: ["x"] }, created_at: "2026-12-01T01:00:00Z" },
      { id: "2", kind: "dibby", body: "Locked in", template: { k: "locked" }, created_at: "2026-12-01T02:00:00Z" },
      { id: "3", kind: "text", body: "hi", template: null, created_at: "2026-12-01T03:00:00Z" },
      { id: "4", kind: "dibby", body: "Dibby picked B and it's locked in · asked by Josh", template: { k: "ask" }, created_at: "2026-12-01T04:00:00Z" },
    ]);
    expect(log.map((l) => l.id)).toEqual(["4", "1"]);
  });
});

import { askKindOf } from "./ask-dibby";

describe("Ask Dibby links", () => {
  it("only runs requests Dibby takes", () => {
    expect(askKindOf("spots")).toBe("spots");
    expect(askKindOf("owes")).toBeNull();
    expect(askKindOf(undefined)).toBeNull();
  });
});
