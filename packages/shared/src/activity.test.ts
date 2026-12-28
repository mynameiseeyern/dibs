import { describe, expect, it } from "vitest";
import { canPostNote, latestLine } from "./activity";

describe("Activity notes", () => {
  it("lets hosts with an account post, while they can take part", () => {
    expect(canPostNote({ role: "organiser", user_id: "u" }, "full")).toBe(true);
    expect(canPostNote({ role: "cohost", user_id: "u" }, "full")).toBe(true);
    expect(canPostNote({ role: "guest", user_id: "u" }, "full")).toBe(false);
    expect(canPostNote({ role: "organiser", user_id: null }, "full")).toBe(false);
    expect(canPostNote({ role: "cohost", user_id: "u" }, "read")).toBe(false);
    expect(canPostNote(null, "full")).toBe(false);
  });
});

describe("latestLine", () => {
  const m = (at: string, kind: string, body: string, author: string | null = null) => ({ at, kind, body, author });
  it("is the newest thing, with a name on notes", () => {
    expect(latestLine([])).toBeNull();
    expect(latestLine([m("2", "system", "Mia is in"), m("1", "text", "hi", "Sam Lee")])).toBe("Mia is in");
    expect(latestLine([m("1", "system", "Mia is in"), m("2", "text", "meet\nout front", "Sam Lee")])).toBe("Sam: meet out front");
  });
});
