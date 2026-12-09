import { describe, expect, it } from "vitest";
import {
  cleanBody,
  cleanPhotos,
  cleanContext,
  isDone,
  MAX_BODY,
  MAX_TITLE,
  sortThreads,
  statusAfterMessage,
  statusLine,
  threadUnread,
  titleFrom,
  updatesUnread,
  visibleUpdates,
} from "./inbox";

describe("cleanBody", () => {
  it("keeps line breaks but squashes blank runs and spaces", () => {
    expect(cleanBody("  Steps:\r\n1.  open  plan\n\n\n\n2. tap vote  \n")).toBe("Steps:\n1. open plan\n\n2. tap vote");
  });
  it("is empty for nothing worth sending", () => {
    expect(cleanBody("   \n\n ")).toBe("");
    expect(cleanBody(42)).toBe("");
  });
  it("cuts to the limit", () => {
    expect(cleanBody("a".repeat(MAX_BODY + 50))).toHaveLength(MAX_BODY);
  });
});

describe("titleFrom", () => {
  it("uses the first line", () => {
    expect(titleFrom("\nVote button does nothing\nOn iPhone 15")).toBe("Vote button does nothing");
  });
  it("cuts long lines at a word", () => {
    const t = titleFrom("word ".repeat(40).trim());
    expect(t.length).toBeLessThanOrEqual(MAX_TITLE);
    expect(t.endsWith("word…")).toBe(true);
  });
});

describe("cleanContext", () => {
  it("keeps known fields and drops the rest", () => {
    expect(cleanContext({ platform: "ios", app_version: "1.0.0", device: "iPhone16,2", secret: "x", screen: "  " })).toEqual({
      platform: "ios",
      app_version: "1.0.0",
      device: "iPhone16,2",
    });
    expect(cleanContext({ platform: "windows" })).toEqual({});
    expect(cleanContext(null)).toEqual({});
  });
});

describe("statuses", () => {
  it("a person replying to a done thread reopens it", () => {
    expect(statusAfterMessage("fixed", "person")).toBe("looking");
    expect(statusAfterMessage("closed", "person")).toBe("looking");
  });
  it("anything else leaves it alone", () => {
    expect(statusAfterMessage("planned", "person")).toBe("planned");
    expect(statusAfterMessage("fixed", "team")).toBe("fixed");
  });
  it("knows what's done", () => {
    expect(isDone("fixed")).toBe(true);
    expect(isDone("planned")).toBe(false);
  });
  it("writes the status line", () => {
    expect(statusLine("planned", "Ee")).toBe("Ee moved this to Planned");
    expect(statusLine("fixed", "Ee", "Crews are here")).toBe("Ee marked this fixed in “Crews are here”");
  });
});

describe("visibleUpdates", () => {
  const u = (id: string, posted_at: string) => ({ id, posted_at });
  const all = [u("a", "2026-10-01"), u("b", "2026-11-01"), u("c", "2026-12-01"), u("d", "2026-12-20")];
  it("shows what's new since they arrived, plus the latest before", () => {
    expect(visibleUpdates(all, "2026-12-10").map((x) => x.id)).toEqual(["d", "c"]);
  });
  it("shows only the latest to someone brand new", () => {
    expect(visibleUpdates(all, "2027-01-01").map((x) => x.id)).toEqual(["d"]);
  });
  it("shows everything to someone who was here first", () => {
    expect(visibleUpdates(all, "2026-09-01").map((x) => x.id)).toEqual(["d", "c", "b", "a"]);
  });
});

describe("unread", () => {
  it("a thread is unread when the team wrote after the last read", () => {
    expect(threadUnread({ last_team_at: "2026-12-02", last_read_at: "2026-12-01" })).toBe(true);
    expect(threadUnread({ last_team_at: "2026-12-01", last_read_at: "2026-12-02" })).toBe(false);
    expect(threadUnread({ last_team_at: null, last_read_at: null })).toBe(false);
    expect(threadUnread({ last_team_at: "2026-12-01", last_read_at: null })).toBe(true);
  });
  it("counts updates since the last read", () => {
    const ups = [{ posted_at: "2026-12-01" }, { posted_at: "2026-12-05" }];
    expect(updatesUnread(ups, "2026-12-02")).toBe(1);
    expect(updatesUnread(ups, null)).toBe(2);
  });
});

describe("sortThreads", () => {
  it("puts open threads first, newest activity first", () => {
    const t = (id: string, status: "received" | "fixed", last_message_at: string) => ({ id, status, last_message_at });
    const sorted = sortThreads([t("old", "received", "2026-12-01"), t("done", "fixed", "2026-12-09"), t("new", "received", "2026-12-05")]);
    expect(sorted.map((x) => x.id)).toEqual(["new", "old", "done"]);
  });
});

describe("cleanPhotos", () => {
  const me = "11111111-1111-4111-8111-111111111111";
  const shot = (n: number, ext = "png") => `${me}/0000000${n}-0000-4000-8000-000000000000.${ext}`;
  it("keeps only their own uploads, up to three, no repeats", () => {
    const other = "22222222-2222-4222-8222-222222222222/00000001-0000-4000-8000-000000000000.png";
    expect(cleanPhotos([shot(1), shot(1), other, "../etc/passwd", 5, shot(2, "jpg"), shot(3), shot(4)], me)).toEqual([shot(1), shot(2, "jpg"), shot(3)]);
  });
  it("is empty for anything else", () => {
    expect(cleanPhotos("nope", me)).toEqual([]);
  });
});
