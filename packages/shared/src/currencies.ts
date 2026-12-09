// A plan's currency (amounts are always integer cents with a currency code). One currency per plan:
// the first bill picks it, and every bill after uses the same, so splits and netting never mix
// currencies. Two-decimal currencies only, so "186.00" and the cents maths work the same everywhere.

export const CURRENCIES = ["AUD", "NZD", "HKD", "SGD", "MYR", "PHP", "INR", "THB", "USD", "CAD", "GBP", "EUR", "CHF", "AED"] as const;
export type Currency = (typeof CURRENCIES)[number];
export const isCurrency = (v: unknown): v is Currency => typeof v === "string" && (CURRENCIES as readonly string[]).includes(v);
export const DEFAULT_CURRENCY: Currency = "AUD";

const EURO = ["AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES"];
const BY_REGION: Record<string, Currency> = {
  AU: "AUD", NZ: "NZD", HK: "HKD", SG: "SGD", MY: "MYR", PH: "PHP", IN: "INR", TH: "THB",
  US: "USD", CA: "CAD", GB: "GBP", CH: "CHF", LI: "CHF", AE: "AED",
  ...Object.fromEntries(EURO.map((r) => [r, "EUR" as Currency])),
};

/** The usual currency where someone is. AUD when there's no telling, or it isn't one we split in. */
export const currencyFor = (region: string | null | undefined): Currency => BY_REGION[region?.toUpperCase() ?? ""] ?? DEFAULT_CURRENCY;

/** The plan's currency: whatever its bills are in. Null before the first bill (so it can still be picked). */
export function planCurrency(bills: { currency: string | null | undefined }[]): Currency | null {
  const c = bills.find((b) => isCurrency(b.currency))?.currency;
  return isCurrency(c) ? c : null;
}

/** "HK$" for a field's prefix, "$" for AUD. */
export function currencySymbol(currency: string): string {
  try {
    return (
      new Intl.NumberFormat("en-AU", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value ??
      currency
    );
  } catch {
    return "$";
  }
}

/** For the picker: "HKD · Hong Kong dollar". */
export function currencyName(currency: string): string {
  try {
    const name = new Intl.DisplayNames(["en-AU"], { type: "currency" }).of(currency);
    return name ? `${currency} · ${name}` : currency;
  } catch {
    return currency;
  }
}
