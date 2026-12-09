import { describe, expect, it } from "vitest";
import { cleanPay, decodePay, defaultMethod, encodePay, methodsFor, regionOf, showPay } from "./pay-methods";

describe("regions", () => {
  it("reads the region from a locale", () => {
    expect(regionOf("en-AU")).toBe("AU");
    expect(regionOf("zh-Hant-HK")).toBe("HK");
    expect(regionOf("HK")).toBe("HK");
    expect(regionOf("en_GB")).toBe("GB");
    expect(regionOf("en")).toBeNull();
    expect(regionOf(null)).toBeNull();
  });
  it("puts the usual way first", () => {
    expect(defaultMethod("AU")).toBe("payid");
    expect(methodsFor("HK").slice(0, 2)).toEqual(["fps", "payme"]);
    expect(defaultMethod("SG")).toBe("paynow");
    expect(defaultMethod("US")).toBe("venmo");
    expect(defaultMethod("GB")).toBe("cashapp");
    expect(methodsFor("GB")).toContain("monzo");
    expect(defaultMethod("DE")).toBe("iban");
    expect(defaultMethod("JP")).toBe("wise");
    expect(defaultMethod(null)).toBe("payid");
  });
  it("still offers every method", () => {
    expect(new Set(methodsFor("HK")).size).toBe(methodsFor("AU").length);
  });
});

describe("cleaning and storing", () => {
  it("keeps a PayID as it always was", () => {
    expect(encodePay(cleanPay("payid", " 0412 345 678 ")!)).toBe("0412 345 678");
    expect(decodePay("ee@example.com")).toEqual({ method: "payid", value: "ee@example.com" });
  });
  it("prefixes everything else, and reads it back", () => {
    const fps = cleanPay("fps", "9123 4567")!;
    expect(encodePay(fps)).toBe("fps:9123 4567");
    expect(decodePay("fps:9123 4567")).toEqual(fps);
  });
  it("takes just the handle from a pasted link or @", () => {
    expect(cleanPay("paypal", "https://www.paypal.me/EeNg/20")).toEqual({ method: "paypal", value: "EeNg" });
    expect(cleanPay("venmo", "@ee-ng")).toEqual({ method: "venmo", value: "ee-ng" });
    expect(cleanPay("cashapp", "$eeng")).toEqual({ method: "cashapp", value: "eeng" });
  });
  it("refuses a handle that isn't one", () => {
    expect(cleanPay("paypal", "not a name!")).toBeNull();
    expect(cleanPay("bank", "   ")).toBeNull();
    expect(cleanPay("payid", 4)).toBeNull();
  });
  it("treats an unknown method as PayID", () => {
    expect(cleanPay("bitcoin", "abc")).toEqual({ method: "payid", value: "abc" });
    expect(decodePay("bitcoin:abc")).toEqual({ method: "payid", value: "bitcoin:abc" });
  });
});

describe("showing it", () => {
  it("builds an https link for link methods only", () => {
    expect(showPay({ method: "paypal", value: "EeNg" })).toEqual({ label: "PayPal", value: "paypal.me/EeNg", link: "https://paypal.me/EeNg" });
    expect(showPay({ method: "payid", value: "0412345678" })).toEqual({ label: "PayID", value: "0412345678", link: null });
  });
});
