import { describe, expect, it } from "vitest";
import { currencyFor, currencySymbol, isCurrency, planCurrency } from "./currencies";
import { formatAud } from "./bills";

describe("currencies", () => {
  it("picks the usual one for a region", () => {
    expect(currencyFor("HK")).toBe("HKD");
    expect(currencyFor("de")).toBe("EUR");
    expect(currencyFor("JP")).toBe("AUD");
    expect(currencyFor(null)).toBe("AUD");
  });
  it("only splits in two-decimal currencies", () => {
    expect(isCurrency("HKD")).toBe(true);
    expect(isCurrency("JPY")).toBe(false);
  });
  it("takes the plan's from its first bill", () => {
    expect(planCurrency([])).toBeNull();
    expect(planCurrency([{ currency: "HKD" }, { currency: "AUD" }])).toBe("HKD");
    expect(planCurrency([{ currency: null }])).toBeNull();
  });
  it("formats and labels", () => {
    expect(formatAud(18600, "HKD")).toMatch(/HK.*186\.00/);
    expect(formatAud(18600)).toBe("$186.00");
    expect(currencySymbol("AUD")).toBe("$");
    expect(currencySymbol("GBP")).toBe("£");
  });
});
