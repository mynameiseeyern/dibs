import { describe, expect, it } from "vitest";
import { canPostNote } from "./activity";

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
