// How people get paid back, by region. Dibby never holds or moves money: it only shows the payer's
// details to the people who owe them (the same rules as PayID always had). Pure, so it's tested.
//
// Stored in the existing `payid` text fields (profiles, bills, receipts) so nothing in the schema or
// the store changes: a PayID stays as it always was (no prefix), anything else is "method:value".
// Link methods store only the handle and build the https link here, so nobody can slip in a link of
// their own.

export const PAY_METHODS = [
  "payid",
  "fps",
  "payme",
  "paynow",
  "duitnow",
  "gcash",
  "upi",
  "venmo",
  "cashapp",
  "zelle",
  "monzo",
  "uk_bank",
  "iban",
  "revolut",
  "wise",
  "paypal",
  "bank",
] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export const isPayMethod = (v: unknown): v is PayMethod => typeof v === "string" && (PAY_METHODS as readonly string[]).includes(v);

interface MethodInfo {
  /** What it's called where people use it. */
  label: string;
  /** The field's label: "Your PayID". */
  field: string;
  placeholder: string;
  /** Two-letter regions where it's the usual way. Empty: anywhere. */
  regions: string[];
  /** Builds the link to pay, from the handle. Only https. */
  link?: (handle: string) => string;
  /** Strips what people tend to type before the handle (@, $, a pasted link). */
  handle?: (raw: string) => string;
}

const EU = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];
const IBAN_TOO = ["CH", "NO", "IS", "LI", "GB", "AE", "SA", "TR", "IL"];

/** The part after the last slash or the given prefix, trimmed: "https://paypal.me/ee" → "ee". */
const after = (prefix: RegExp) => (raw: string) => raw.trim().replace(/^https?:\/\//i, "").replace(prefix, "").replace(/^[@$]/, "").split(/[/?#]/)[0] ?? "";

export const METHOD: Record<PayMethod, MethodInfo> = {
  payid: { label: "PayID", field: "Your PayID", placeholder: "Phone, email or ABN", regions: ["AU"] },
  fps: { label: "FPS", field: "Your FPS ID", placeholder: "Phone, email or FPS ID", regions: ["HK"] },
  payme: { label: "PayMe", field: "Your PayMe link name", placeholder: "Your PayMe name", regions: ["HK"], link: (h) => `https://payme.hsbc/${encodeURIComponent(h)}`, handle: after(/^payme\.hsbc\//i) },
  paynow: { label: "PayNow", field: "Your PayNow", placeholder: "Phone or UEN", regions: ["SG"] },
  duitnow: { label: "DuitNow", field: "Your DuitNow ID", placeholder: "Phone, IC or account number", regions: ["MY"] },
  gcash: { label: "GCash", field: "Your GCash number", placeholder: "09XX XXX XXXX", regions: ["PH"] },
  upi: { label: "UPI", field: "Your UPI ID", placeholder: "name@bank", regions: ["IN"] },
  venmo: { label: "Venmo", field: "Your Venmo", placeholder: "@username", regions: ["US"], link: (h) => `https://venmo.com/u/${encodeURIComponent(h)}`, handle: after(/^(account\.)?venmo\.com\/(u\/)?/i) },
  cashapp: { label: "Cash App", field: "Your Cash App", placeholder: "$cashtag", regions: ["US", "GB"], link: (h) => `https://cash.app/$${encodeURIComponent(h)}`, handle: after(/^cash\.app\//i) },
  zelle: { label: "Zelle", field: "Your Zelle", placeholder: "Phone or email", regions: ["US"] },
  monzo: { label: "Monzo", field: "Your Monzo.me name", placeholder: "Your Monzo.me name", regions: ["GB"], link: (h) => `https://monzo.me/${encodeURIComponent(h)}`, handle: after(/^monzo\.me\//i) },
  uk_bank: { label: "Bank transfer", field: "Your sort code and account number", placeholder: "12-34-56 12345678", regions: ["GB"] },
  iban: { label: "IBAN", field: "Your IBAN", placeholder: "DE89 3704 0044 0532 0130 00", regions: [...EU, ...IBAN_TOO] },
  revolut: { label: "Revolut", field: "Your Revtag", placeholder: "@revtag", regions: [...EU, "GB", "IE"], link: (h) => `https://revolut.me/${encodeURIComponent(h)}`, handle: after(/^revolut\.me\//i) },
  wise: { label: "Wise", field: "Your Wisetag", placeholder: "@wisetag", regions: [], link: (h) => `https://wise.com/pay/me/${encodeURIComponent(h)}`, handle: after(/^wise\.com\/pay\/me\//i) },
  paypal: { label: "PayPal", field: "Your PayPal.Me name", placeholder: "Your PayPal.Me name", regions: [], link: (h) => `https://paypal.me/${encodeURIComponent(h)}`, handle: after(/^(www\.)?paypal\.me\//i) },
  bank: { label: "Bank details", field: "Your bank details", placeholder: "Account name, bank and number", regions: [] },
};

export const MAX_PAY = 120;

/** "AU" from "en-AU", "zh-Hant-HK", "en_AU" or "AU". Null when it can't tell ("en"). */
export function regionOf(localeOrRegion: string | null | undefined): string | null {
  if (!localeOrRegion) return null;
  const parts = localeOrRegion.trim().split(/[-_]/);
  if (parts.length === 1) return /^[A-Z]{2}$/.test(parts[0]!) ? parts[0]! : null;
  const region = [...parts].reverse().find((p, i) => i < parts.length - 1 && /^[A-Za-z]{2}$/.test(p));
  return region ? region.toUpperCase() : null;
}

/** The methods for a region first (its usual ones, then the ones that work anywhere), then the rest. */
export function methodsFor(region: string | null | undefined): PayMethod[] {
  const r = region?.toUpperCase() ?? "AU";
  const local = PAY_METHODS.filter((m) => METHOD[m].regions.includes(r));
  const anywhere = PAY_METHODS.filter((m) => METHOD[m].regions.length === 0);
  const rest = PAY_METHODS.filter((m) => !local.includes(m) && !anywhere.includes(m));
  // Nothing local (say Japan): PayPal, Wise and bank details first.
  return [...local, ...anywhere, ...rest];
}

/** The method someone in this region most likely uses. */
export const defaultMethod = (region: string | null | undefined): PayMethod => methodsFor(region)[0]!;

export interface Pay {
  method: PayMethod;
  value: string;
}

/** What someone typed, cleaned up for its method. Null when there's nothing usable. */
export function cleanPay(method: unknown, raw: unknown): Pay | null {
  const m: PayMethod = isPayMethod(method) ? method : "payid";
  if (typeof raw !== "string") return null;
  const info = METHOD[m];
  const value = (info.handle ? info.handle(raw) : raw.replace(/\s+/g, " ").trim()).slice(0, MAX_PAY);
  if (!value) return null;
  if (info.link && !/^[A-Za-z0-9._-]{1,60}$/.test(value)) return null;
  return { method: m, value };
}

/** For the `payid` column: a PayID as it always was, anything else "method:value". */
export const encodePay = (p: Pay): string => (p.method === "payid" ? p.value : `${p.method}:${p.value}`);

/** Back from the `payid` column. Anything without a known prefix is a PayID, like every old row. */
export function decodePay(stored: string | null | undefined): Pay | null {
  if (!stored) return null;
  const i = stored.indexOf(":");
  const head = i > 0 ? stored.slice(0, i) : "";
  if (head !== "payid" && isPayMethod(head)) return { method: head, value: stored.slice(i + 1) };
  return { method: "payid", value: stored };
}

/** What the people paying back see: "PayPal", "paypal.me/ee", and the link if it has one. */
export function showPay(p: Pay): { label: string; value: string; link: string | null } {
  const info = METHOD[p.method];
  const link = info.link ? info.link(p.value) : null;
  return { label: info.label, value: link ? link.replace(/^https:\/\//, "") : p.value, link };
}
