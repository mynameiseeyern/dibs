import { describe, expect, it } from "vitest";
import { isReaction, nextReaction, REACTIONS, sortRequests, tallyReactions, withReaction, withVote, type PublicRequest } from "./community";

const count = (r: ReturnType<typeof tallyReactions>, e: string) => r.counts.find((c) => c.emoji === e)!.count;

describe("reactions", () => {
  it("counts each emoji, keeps the fixed order and knows yours", () => {
    const r = tallyReactions(
      [
        { user_id: "a", emoji: "🔥" },
        { user_id: "b", emoji: "🔥" },
        { user_id: "me", emoji: "😂" },
        { user_id: "c", emoji: "🍕" },
      ],
      "me",
    );
    expect(r.counts.map((c) => c.emoji)).toEqual([...REACTIONS]);
    expect(count(r, "🔥")).toBe(2);
    expect(count(r, "😂")).toBe(1);
    expect(count(r, "👀")).toBe(0);
    expect(r.mine).toBe("😂");
  });

  it("ignores emoji that aren't in the set", () => {
    expect(isReaction("🍕")).toBe(false);
    expect(tallyReactions([{ user_id: "me", emoji: "🍕" }], "me").mine).toBeNull();
  });

  it("tapping yours takes it off, tapping another swaps", () => {
    expect(nextReaction("🔥", "🔥")).toBeNull();
    expect(nextReaction("🔥", "👀")).toBe("👀");
    expect(nextReaction(null, "🙌")).toBe("🙌");
  });

  it("moves your one reaction between counts", () => {
    const r = tallyReactions([{ user_id: "me", emoji: "🔥" }, { user_id: "a", emoji: "🔥" }], "me");
    const swapped = withReaction(r, "😍");
    expect(count(swapped, "🔥")).toBe(1);
    expect(count(swapped, "😍")).toBe(1);
    expect(swapped.mine).toBe("😍");
    const off = withReaction(swapped, null);
    expect(count(off, "😍")).toBe(0);
    expect(off.mine).toBeNull();
  });
});

describe("feature request votes", () => {
  const req = (title: string, votes: number, status: PublicRequest["status"] = "open"): PublicRequest => ({ id: title, title, status, votes, voted: false });

  it("sorts most votes first, then further along, then by title", () => {
    const list = sortRequests([req("B", 2), req("A", 2), req("C", 5), req("D", 2, "building")]);
    expect(list.map((r) => r.title)).toEqual(["C", "D", "A", "B"]);
  });

  it("one vote each, and taking it back never goes below zero", () => {
    const r = req("A", 0);
    expect(withVote(r, true)).toMatchObject({ voted: true, votes: 1 });
    expect(withVote(withVote(r, true), true).votes).toBe(1);
    expect(withVote({ ...r, voted: true }, false).votes).toBe(0);
  });
});
