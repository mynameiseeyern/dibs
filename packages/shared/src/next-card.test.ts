import { describe, expect, it } from "vitest";
import { nextCard, type NextFacts } from "./next-card";

const now = Date.parse("2027-01-06T01:00:00Z"); // Wed midday in Sydney
const p = (name: string) => ({ id: name, name, colour: "violet" as const });
const url = "https://dibby.social/p/abc?v=2";
const base: NextFacts = {
  status: "locked", starts_at: "2027-01-08T08:00:00Z", host: true, in: true, going: 4, capacity: null, share: { text: `Dumplings · Fri 7pm. You in? 👉 ${url}`, url },
  pending: [], not_seen: [], maybes: [], people: [p("Ee"), p("Sam")], can_nudge: true, bills: true, details: [], bringing: [],
};
const at = (f: Partial<NextFacts>, t = now) => nextCard({ ...base, ...f }, t);
const meet = { id: "meeting_point", label: "Meeting point", value: "Surf club", icon: "ri-map-pin-user-line" };

describe("nextCard", () => {
  it("gets people in while it's just you, with the message they'll get", () => {
    expect(at({ going: 1 })).toMatchObject({ kind: "invite", message: { text: "Dumplings · Fri 7pm. You in?", link: "dibby.social/p/abc" }, action: "share" });
    expect(at({ going: 1, capacity: 1 })).toBeNull();
    expect(at({ going: 1, in: false })).toBeNull();
  });
  it("chases whoever hasn't said, for hosts", () => {
    expect(at({ pending: [p("Louis Li"), p("Mia C")] })).toMatchObject({ kind: "nudge", title: "2 haven't said yet", body: "Waiting on Louis and Mia.", action: "nudge" });
    expect(at({ pending: [p("Mia C")] })).toMatchObject({ title: "Mia hasn't said yet", cta: "Nudge them" });
    expect(at({ pending: [p("Mia")], can_nudge: false })).toMatchObject({ action: "share" });
    expect(at({ pending: [p("Mia")], host: false })).toBeNull();
  });
  it("can only nudge people on the plan, and falls back to the maybes", () => {
    expect(at({ pending: [p("Mia")], not_seen: [p("Louis")] })).toMatchObject({ title: "2 haven't said yet", body: "Waiting on Mia and Louis.", action: "share" });
    expect(at({ maybes: [p("Mia C")] })).toMatchObject({ title: "Mia's still a maybe", action: "share" });
    expect(at({ maybes: [p("Mia"), p("Sam")] })).toMatchObject({ title: "2 are still a maybe" });
    expect(at({ pending: [p("Louis")], maybes: [p("Mia")] })).toMatchObject({ title: "Louis hasn't said yet", action: "nudge" });
  });
  it("says what you need the day before, meeting point first, and never a ticket link", () => {
    const f = { starts_at: "2027-01-07T08:00:00Z", details: [{ id: "dress_code", label: "Dress code", value: "All black", icon: "ri-t-shirt-line" }, { ...meet, id: "tickets", value: "https://x" }, meet], bringing: ["Ice"] };
    const c = at(f)!;
    expect(c).toMatchObject({ kind: "soon", title: "See you tomorrow", action: null });
    expect(c.facts!.map((x) => x.text)).toEqual(["Surf club", "All black", "You're bringing ice"]);
    expect(at({ starts_at: f.starts_at })).toBeNull();
    expect(at({ ...f, starts_at: base.starts_at })).toBeNull();
    expect(at({ ...f, in: false })).toBeNull();
  });
  it("chases people the day before, but not on the day", () => {
    const f = { details: [meet], pending: [p("Mia")] };
    expect(at({ ...f, starts_at: "2027-01-07T08:00:00Z" })!.kind).toBe("nudge");
    expect(at({ ...f, starts_at: "2027-01-06T08:00:00Z" })).toMatchObject({ kind: "soon", title: "It's today" });
    expect(at({ ...f, starts_at: "2027-01-06T00:00:00Z" })).toMatchObject({ kind: "soon", title: "It's on now" });
  });
  it("asks hosts who came once it's been", () => {
    const f = { starts_at: "2027-01-05T08:00:00Z" };
    expect(at(f)).toMatchObject({ kind: "wrap", action: "wrap", people: base.people });
    expect(at({ ...f, bills: false })!.body).toBe("Tap anyone who didn't.");
    expect(at({ ...f, host: false })).toBeNull();
  });
  it("leaves voting, wrapped and called off alone", () => {
    for (const status of ["voting", "wrapped", "cancelled"] as const) expect(at({ status, going: 1 })).toBeNull();
  });
});
