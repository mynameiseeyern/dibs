import { describe, expect, it } from "vitest";
import { planShareText, type ShareFacts } from "./share-text";

const url = "https://dibby.social/p/abc";
const base: ShareFacts = {
  title: "Friday dinner", when: "Fri 7pm", place: "Chat Thai", url, voting: false, deadline: null, going: 1, capacity: null,
  waitlist: 0, toReply: 0, knowsEveryone: false, someOut: false, amIn: true, isHost: true, phase: "before",
};
const text = (f: Partial<ShareFacts> = {}) => planShareText({ ...base, ...f });
const H = "Friday dinner · Fri 7pm · Chat Thai";

describe("planShareText", () => {
  it("keeps a brand new plan plain", () => {
    expect(text()).toBe(`${H}. You in? 👉 ${url}`);
  });
  it("says the place is up for a vote, not a place", () => {
    expect(text({ voting: true, deadline: "Thu 6pm", going: 3 })).toBe(`Friday dinner · Fri 7pm. Place is up for a vote till Thu 6pm. 3 in so far. You in? 👉 ${url}`);
  });
  it("counts spots left when there's a limit", () => {
    expect(text({ going: 4, capacity: 6 })).toBe(`${H}. 4 in, 2 spots left. You in? 👉 ${url}`);
    expect(text({ going: 5, capacity: 6 })).toContain("5 in, 1 spot left.");
    expect(text({ going: 1, capacity: 6 })).toContain(". 5 spots left.");
  });
  it("counts who's still to reply when we know", () => {
    expect(text({ going: 4, toReply: 2, knowsEveryone: true })).toContain("4 in, 2 still to reply.");
  });
  it("says everyone's in once the whole crew is", () => {
    expect(text({ going: 5, knowsEveryone: true })).toBe(`${H}. Everyone's in. Can't wait! 🎉 All the details 👉 ${url}`);
    expect(text({ going: 5, knowsEveryone: true, someOut: true })).toContain("Everyone's replied, 5 in. Can't wait!");
    expect(text({ going: 5, knowsEveryone: true, voting: true })).toContain("Get your vote in 👉");
  });
  it("never claims everyone's in on a plain link", () => {
    expect(text({ going: 5 })).toContain("5 in so far. You in?");
  });
  it("says it's full, and points to the waitlist once there is one", () => {
    expect(text({ going: 6, capacity: 6 })).toContain("Full house, all 6 spots gone. Can't wait!");
    expect(text({ going: 6, capacity: 6, waitlist: 1 })).toBe(`${H}. All 6 spots are gone, but there's a waitlist. Want in? 👉 ${url}`);
  });
  it("doesn't look forward to it for someone who isn't going", () => {
    expect(text({ going: 5, knowsEveryone: true, amIn: false })).not.toContain("Can't wait");
  });
  it("speaks for a guest who's in", () => {
    expect(text({ going: 4, isHost: false })).toBe(`I'm in for ${H}. 4 in so far. You coming? 👉 ${url}`);
    expect(text({ going: 4, isHost: false, amIn: false })).toContain("You in?");
  });
  it("adds the forecast", () => {
    expect(text({ weather: { label: "Mostly sunny", temp: "18–24°", wet: false, rainChance: 5 } })).toBe(`${H}. Forecast says mostly sunny, 18–24°. You in? 👉 ${url}`);
    expect(text({ weather: { label: "Light rain", temp: "19°", wet: true, rainChance: 70 } })).toContain("Forecast says 70% chance of rain, 19°, so bring a brolly ☔ You in?");
  });
  it("drops the ask once it's started", () => {
    expect(text({ phase: "on", going: 4 })).toBe(`${H}. It's on now. 👉 ${url}`);
    expect(text({ phase: "over", going: 4 })).toBe(`${H} 👉 ${url}`);
  });
});
