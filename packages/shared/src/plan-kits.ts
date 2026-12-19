// Plan kits (Linear project P-ARV-7): the kind of plan (Food, Run, Clubbing…) sets it up. Pure, so it's tested.
// Like plan types and crew kinds, a kit only sets starting defaults when a plan's made: the organiser can
// turn any extra back on or off in Edit plan, and a plan that's already up never changes on its own.
// The type (Two of us, Group, Hosting) says who it's for; the kind says what it is. They don't overlap.

import type { PlanExtra } from "./plans";

/** Pieces a kit turns on. Built one by one (ARV-153, ARV-154): until then they're only listed here. */
export type KitFeature = "bring_list" | "private_details";

/** Optional fields a kit shows in the preview and Edit plan (ARV-155), never extra make-a-plan steps. */
export type KitField = "cost_per_head" | "meeting_point" | "home_by" | "dress_code" | "cover_charge" | "tickets" | "distance" | "pace";

export interface Kit {
  /** Extras that start off. Everything else starts on. */
  extrasOff: readonly PlanExtra[];
  features: readonly KitFeature[];
  fields: readonly KitField[];
}

/** Custom kinds, no kind, and anything unknown: everything on, like every plan before kits. */
export const PLAIN_KIT: Kit = { extrasOff: [], features: [], fields: [] };

/** Keyed by the preset labels in `PLAN_CATEGORIES` (`cleanCategory` matches them case-blind). */
const KITS: Record<string, Kit> = {
  Food: { extrasOff: [], features: [], fields: ["cost_per_head"] },
  Drinks: { extrasOff: [], features: [], fields: ["meeting_point", "home_by"] },
  // Everyone pays their own way in.
  Clubbing: { extrasOff: ["bills"], features: [], fields: ["dress_code", "cover_charge", "tickets", "meeting_point"] },
  // Just the place and the time.
  Coffee: { extrasOff: ["chat", "bills", "recap"], features: [], fields: [] },
  Walk: { extrasOff: ["bills"], features: [], fields: ["meeting_point", "distance"] },
  Run: { extrasOff: ["bills"], features: [], fields: ["meeting_point", "distance", "pace"] },
  Sport: { extrasOff: [], features: ["bring_list"], fields: [] },
  Games: { extrasOff: [], features: ["bring_list", "private_details"], fields: [] },
  Social: { extrasOff: [], features: ["bring_list", "private_details"], fields: [] },
  // Tickets never go on the bill (everyone buys their own); food after still can.
  Event: { extrasOff: [], features: [], fields: ["tickets"] },
};

export function kitFor(category: string | null | undefined): Kit {
  return (category && KITS[category]) || PLAIN_KIT;
}

/** What a new plan's `extras_off` starts as. A copy, so it's safe to store. */
export const kitExtrasOff = (category: string | null | undefined): PlanExtra[] => [...kitFor(category).extrasOff];

// ---------- What a kit turns on, per plan (ARV-153 to ARV-156) ----------
// Kept in its own table (`plan_kits`, migration 0046), never on the plan row, so the private note can't
// ride along to previews, share text or Dibby. Read it with `lib/plan-kit-store.ts` on the server.

export const KIT_FEATURES: readonly { id: KitFeature; label: string; icon: string; hint: string }[] = [
  { id: "bring_list", label: "Bring list", icon: "ri-shopping-basket-2-line", hint: "List what's needed and people call dibs on what they're bringing." },
  { id: "private_details", label: "Private details", icon: "ri-lock-2-line", hint: "A door code or unit number only people going can see." },
];
export const isKitFeature = (v: unknown): v is KitFeature => KIT_FEATURES.some((f) => f.id === v);

export interface KitFieldMeta {
  id: KitField;
  label: string;
  icon: string;
  placeholder: string;
  max: number;
}
export const KIT_FIELDS: readonly KitFieldMeta[] = [
  { id: "meeting_point", label: "Meeting point", icon: "ri-map-pin-user-line", placeholder: "Out the front of the station", max: 80 },
  { id: "home_by", label: "Heading home by", icon: "ri-moon-line", placeholder: "Midnight-ish", max: 40 },
  { id: "dress_code", label: "Dress code", icon: "ri-t-shirt-line", placeholder: "All black", max: 60 },
  { id: "cover_charge", label: "Cover charge", icon: "ri-coupon-line", placeholder: "$20 before 11", max: 40 },
  { id: "tickets", label: "Tickets", icon: "ri-ticket-2-line", placeholder: "https://…", max: 300 },
  { id: "cost_per_head", label: "Rough cost per head", icon: "ri-money-dollar-circle-line", placeholder: "About $40", max: 40 },
  { id: "distance", label: "Distance or route", icon: "ri-route-line", placeholder: "5k, Bay Run loop", max: 60 },
  { id: "pace", label: "Pace", icon: "ri-speed-line", placeholder: "Chatty, about 6:00/km", max: 40 },
];
export const isKitField = (v: unknown): v is KitField => KIT_FIELDS.some((f) => f.id === v);
export const fieldMeta = (id: KitField) => KIT_FIELDS.find((f) => f.id === id)!;

export type KitDetails = Partial<Record<KitField, string>>;

export interface PlanKitState {
  features_on: KitFeature[];
  /** Only for people going (and hosts). */
  private_note: string | null;
  details: KitDetails;
}
export const EMPTY_KIT_STATE: PlanKitState = { features_on: [], private_note: null, details: {} };

/** A new plan's kit state: its kind's features on, nothing filled in. */
export const kitStateFor = (category: string | null | undefined): PlanKitState => ({ ...EMPTY_KIT_STATE, features_on: [...kitFor(category).features] });

const oneLine = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** A tickets link has to be a real https link: never opened as typed otherwise. */
export function cleanTicketsLink(v: unknown): string | null {
  const s = oneLine(v, fieldMeta("tickets").max);
  if (!s) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    if (u.protocol !== "https:" || !u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** A field's value, cleaned. Empty clears it; a bad tickets link is an error. */
export function cleanField(id: KitField, v: unknown): { value: string | null } | { error: string } {
  const s = oneLine(v, fieldMeta(id).max);
  if (!s) return { value: null };
  if (id === "tickets") {
    const link = cleanTicketsLink(s);
    return link ? { value: link } : { error: "That tickets link doesn't look right. Paste the whole https:// link." };
  }
  return { value: s };
}

export const withField = (details: KitDetails, id: KitField, value: string | null): KitDetails => {
  const next = { ...details };
  if (value) next[id] = value;
  else delete next[id];
  return next;
};

/** Fields Edit plan offers: the kind's own, plus any filled in already (the kind may have changed). */
export function fieldsShown(category: string | null | undefined, details: KitDetails): KitField[] {
  const kit = kitFor(category).fields;
  return KIT_FIELDS.map((f) => f.id).filter((id) => kit.includes(id) || Boolean(details[id]));
}

/** Filled-in fields, in the order they're listed, for the plan page. */
export const filledFields = (details: KitDetails): { id: KitField; value: string }[] =>
  KIT_FIELDS.filter((f) => details[f.id]).map((f) => ({ id: f.id, value: details[f.id]! }));

export const PRIVATE_NOTE_MAX = 500;
export const cleanPrivateNote = (v: unknown): string | null =>
  String(v ?? "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, PRIVATE_NOTE_MAX) || null;

/** Who sees the private note: people going (not waitlisted) and hosts. Same line as voting and chat. */
export const seesPrivateNote = (me: { rsvp: string | null; waitlisted: boolean; role: string } | null) =>
  Boolean(me && (me.role === "organiser" || me.role === "cohost" || (me.rsvp === "in" && !me.waitlisted)));

/**
 * Changing a plan's kind (ARV-156): the new kit's extras and features come on. Nothing the organiser
 * set is switched off. `turnedOn` names what came on, for the toast and the chat.
 */
export function kindChange(
  from: { extrasOff: readonly string[]; featuresOn: readonly KitFeature[] },
  category: string | null | undefined,
  extraLabels: Record<string, string>,
): { extrasOff: string[]; featuresOn: KitFeature[]; turnedOn: string[] } {
  const kit = kitFor(category);
  const extrasOff = from.extrasOff.filter((x) => (kit.extrasOff as readonly string[]).includes(x));
  const featuresOn = [...from.featuresOn, ...kit.features.filter((f) => !from.featuresOn.includes(f))];
  const turnedOn = [
    ...from.extrasOff.filter((x) => !extrasOff.includes(x)).map((x) => extraLabels[x] ?? x),
    ...kit.features.filter((f) => !from.featuresOn.includes(f)).map((f) => KIT_FEATURES.find((k) => k.id === f)!.label),
  ];
  return { extrasOff, featuresOn, turnedOn };
}

// ---------- Bring list (ARV-153) ----------

export const BRING_ITEM_MAX = 60;
export const BRING_LIST_MAX = 30;
export const cleanBringItem = (v: unknown): string | null => oneLine(v, BRING_ITEM_MAX) || null;

export interface BringItemRow {
  id: string;
  plan_id: string;
  label: string;
  claimed_by: string | null;
  created_at: string;
}

/**
 * Why someone can't call dibs on (or drop) an item, or null when they can. Calling dibs is taking part,
 * so it's for people going, like voting. Only the person who called it can drop it; a host can too.
 */
export type ClaimBlock = "not-going" | "taken" | "not-yours";
export function claimBlock(i: {
  me: { id: string; rsvp: string | null; waitlisted: boolean; role: string };
  item: Pick<BringItemRow, "claimed_by">;
  claim: boolean;
}): ClaimBlock | null {
  const host = i.me.role === "organiser" || i.me.role === "cohost";
  if (!host && !(i.me.rsvp === "in" && !i.me.waitlisted)) return "not-going";
  if (i.claim) return i.item.claimed_by && i.item.claimed_by !== i.me.id ? "taken" : null;
  return i.item.claimed_by && i.item.claimed_by !== i.me.id && !host ? "not-yours" : null;
}

// ---------- API shapes (add-only: old app versions stay installed) ----------

export interface BringItem {
  id: string;
  label: string;
  /** Who called dibs on it (their first name), or null. */
  claimed_by: { id: string; name: string } | null;
  mine: boolean;
}

/** `GET /api/v1/plans/:slug/kit`, and what its actions return. Only for people on the plan. */
export interface PlanKitDetail {
  features_on: KitFeature[];
  /** Null when there isn't one, or you can't see it (not going). */
  private_note: string | null;
  /** Whether there's a note you can't see yet (say you're going to see it). */
  private_note_hidden: boolean;
  details: { id: KitField; label: string; icon: string; value: string }[];
  /** Fields Edit plan offers (hosts only; empty for everyone else). */
  editable_fields: { id: KitField; label: string; placeholder: string; max: number; value: string }[];
  bring: BringItem[];
  can_claim: boolean;
  is_host: boolean;
}
