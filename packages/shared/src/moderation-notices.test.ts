import { describe, expect, it } from "vitest";
import { accountId, removalNotice, reporterNotice } from "./moderation-notices";

describe("moderation notices", () => {
  it("tells the poster what came down, why, that a person decided, and how to appeal", () => {
    const n = removalNotice({ kind: "message", reason: "harassment", snapshot: "you're the worst" }, "removed", "Friday drinks")!;
    expect(n.title).toBe("We took down your message");
    expect(n.body).toContain("Friday drinks");
    expect(n.body).toContain("Bullying or harassment");
    expect(n.body).toContain("wasn't an automatic decision");
    expect(n.body).toContain("Reply here");
    expect(n.body).toContain("you're the worst");
  });

  it("says so when the account is gone too", () => {
    const n = removalNotice({ kind: "photo", reason: "sexual" }, "removed_and_banned")!;
    expect(n.title).toBe("Your account's been removed");
    expect(n.body).toContain("can no longer use the app");
  });

  it("tells the poster nothing when nothing was done", () => {
    expect(removalNotice({ kind: "message", reason: "spam" }, "dismissed")).toBeNull();
  });

  it("tells the reporter either way", () => {
    expect(reporterNotice({ kind: "plan", reason: "illegal" }, "dismissed").body).toContain("staying up");
    expect(reporterNotice({ kind: "plan", reason: "illegal" }, "removed").body).toContain("taken it down");
    expect(reporterNotice({ kind: "plan", reason: "illegal" }, "removed").body).toContain("Breaks the law");
  });

  it("only reaches accounts", () => {
    expect(accountId("u:abc")).toBe("abc");
    expect(accountId("g:abc")).toBeNull();
    expect(accountId(null)).toBeNull();
  });
});
