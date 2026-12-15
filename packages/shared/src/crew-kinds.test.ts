import { describe, expect, it } from "vitest";
import { CREW_KINDS, CREW_KIND_COPY, asCrewKind, crewKindDefaults, isCrewKind } from "./crew-kinds";

describe("crew kinds", () => {
  it("knows its kinds and falls back to mates", () => {
    expect(isCrewKind("sports")).toBe(true);
    expect(isCrewKind("band")).toBe(false);
    expect(asCrewKind(undefined)).toBe("mates");
    expect(asCrewKind("nope")).toBe("mates");
    expect(asCrewKind("trip")).toBe("trip");
  });

  it("has copy for every kind", () => {
    for (const k of CREW_KINDS) expect(CREW_KIND_COPY[k].label).toBeTruthy();
  });

  it("keeps crew plans to the crew unless it's a work crew", () => {
    expect(crewKindDefaults("mates").planVisibility).toBe("crew");
    expect(crewKindDefaults("house").planVisibility).toBe("crew");
    expect(crewKindDefaults("work").planVisibility).toBe("link");
    expect(crewKindDefaults("club").planVisibility).toBe("crew");
  });
});
