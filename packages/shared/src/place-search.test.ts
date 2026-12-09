import { describe, expect, it } from "vitest";
import { boxAround, keepNear, kmApart, placeIntent } from "./place-search";

const MELB = { lat: -37.814, lng: 144.963 };
const HK = { lat: 22.302, lng: 114.177 };

describe("placeIntent", () => {
  it("reads a cuisine with a place in its name as a kind of food", () => {
    expect(placeIntent("Hong Kong street food")).toBe("kind");
    expect(placeIntent("hong kong dumplings")).toBe("kind");
    expect(placeIntent("Korean BBQ")).toBe("kind");
    expect(placeIntent("Japanese restaurants")).toBe("kind");
    expect(placeIntent("cheap dumplings")).toBe("kind");
    expect(placeIntent("bubble tea")).toBe("kind");
  });
  it("reads a place said outright as named", () => {
    expect(placeIntent("ramen in Tokyo")).toBe("named");
    expect(placeIntent("dumplings near Box Hill")).toBe("named");
    expect(placeIntent("Hong Kong street food in Melbourne")).toBe("named");
  });
  it("leaves the rest to Google", () => {
    expect(placeIntent("Dumplings Hong Kong")).toBe("open");
    expect(placeIntent("thai")).toBe("open");
    expect(placeIntent("Bondi Icebergs")).toBe("open");
  });
});

describe("keepNear", () => {
  const near = (n: number) => Array.from({ length: n }, (_, i) => ({ ...MELB, lat: MELB.lat + i * 0.01 }));
  const far = (n: number) => Array.from({ length: n }, (_, i) => ({ ...HK, lat: HK.lat + i * 0.01 }));
  it("keeps only the near ones when most are near", () => {
    expect(keepNear([...near(5), ...far(2)], MELB, 15)).toHaveLength(5);
  });
  it("keeps the far ones when the search named somewhere else", () => {
    const got = keepNear([...near(1), ...far(6)], MELB, 15);
    expect(got).toHaveLength(7);
    expect(got[0]!.lat).toBeCloseTo(MELB.lat);
  });
  it("shows the closest when nothing's near", () => {
    expect(keepNear(far(3), MELB, 15)).toHaveLength(3);
  });
});

describe("boxAround", () => {
  it("is about the size asked for", () => {
    const { rectangle } = boxAround(MELB, 15);
    const corner = { lat: rectangle.high.latitude, lng: MELB.lng };
    expect(kmApart(MELB, corner)).toBeCloseTo(15, 0);
  });
});
