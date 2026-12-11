import { describe, expect, it } from "vitest";
import { hashtags, isDue, kindFor, nextSlot, postProblems, type SocialMedia } from "./social";

const img = (n = 1): SocialMedia[] => Array.from({ length: n }, (_, i) => ({ path: `p/${i}.jpg`, type: "image" }));

describe("instagram posts", () => {
  it("works out the kind from the media", () => {
    expect(kindFor(img())).toBe("image");
    expect(kindFor([{ path: "a.mp4", type: "video" }])).toBe("reel");
    expect(kindFor(img(3))).toBe("carousel");
    expect(kindFor(img(0))).toBeNull();
    expect(kindFor(img(11))).toBeNull();
  });

  it("flags what Instagram would refuse", () => {
    expect(postProblems({ caption: "hi", media: img() })).toEqual([]);
    expect(postProblems({ caption: " ", media: [] })).toEqual(["Add a photo or a video.", "Write a caption."]);
    expect(postProblems({ caption: "#a #b #c #d #e #f", media: img() })).toEqual(["5 hashtags at most."]);
    expect(postProblems({ caption: "x".repeat(2201), media: img() })[0]).toMatch(/1 characters too long/);
  });

  it("counts hashtags, not # inside words", () => {
    expect(hashtags("plans #dibby #uni_life c#sharp")).toBe(2);
  });

  it("picks the next Mon, Wed or Fri at 6pm", () => {
    // Fri 11 Dec 2026, 9:30pm: today's slot has gone, so Mon 14.
    expect(nextSlot("2026-12-11T21:30")).toBe("2026-12-14T18:00");
    // Fri 11 Dec, 9am: tonight.
    expect(nextSlot("2026-12-11T09:00")).toBe("2026-12-11T18:00");
    // Skips taken days.
    expect(nextSlot("2026-12-11T21:30", ["2026-12-14", "2026-12-16"])).toBe("2026-12-18T18:00");
    // Over the year.
    expect(nextSlot("2026-12-31T19:00")).toBe("2027-01-01T18:00");
  });

  it("is due once approved and its time's come", () => {
    const at = "2026-12-14T07:00:00Z";
    expect(isDue({ status: "approved", scheduled_for: at }, Date.parse(at))).toBe(true);
    expect(isDue({ status: "draft", scheduled_for: at }, Date.parse(at))).toBe(false);
    expect(isDue({ status: "approved", scheduled_for: at }, Date.parse(at) - 1)).toBe(false);
    expect(isDue({ status: "approved", scheduled_for: null }, Date.parse(at))).toBe(false);
  });
});
