// Bills in the app: the shapes for `/api/v1/plans/:slug/bills`. The same screen as the web's
// bills page (apps/web/app/p/[slug]/bills/page.tsx), worked out on the server so the app keeps
// the same privacy rules: you see your own share, the payer sees their bill, everyone else sees
// "4 of 6 settled". Add fields, never rename or remove: old app versions stay installed.

import type { MonogramColour } from "./types";

export interface BillPerson {
  id: string;
  name: string;
  colour: MonogramColour;
}

export interface PayTo {
  name: string;
  /** The value to copy: a PayID, an FPS ID, "paypal.me/ee"… (The field's name is from when it was PayID only.) */
  payid: string;
  /** How (`@dibs/shared/pay-methods`). Missing from older servers: PayID. */
  method?: string;
  /** "PayID", "FPS", "PayPal"… */
  label?: string;
  /** An https link that opens the payment app, for link methods. */
  link?: string | null;
}

export interface BillsDetail {
  plan: { slug: string; title: string; status: "voting" | "locked" | "wrapped" | "cancelled"; bills_on: boolean };
  /** Null for someone not on the plan. */
  me: {
    id: string;
    host: boolean;
    organiser: boolean;
    /** Ticked as coming at wrap-up: only they can be on bills or see a PayID. */
    attended: boolean;
    /** No PayID on their profile, so adding a bill asks for one. */
    needs_payid: boolean;
    /**
     * Their own saved pay details, to fill in when they add a bill (only ever their own). Typing
     * different ones on a bill saves those instead. Missing (older servers) or null: none saved.
     */
    pay?: { method: string; value: string } | null;
  } | null;
  /** Hosts, before or after wrap-up: who to tick. Null for everyone else. */
  wrap: {
    /** "ready": it's started. "early": it hasn't yet, wrapping ends it early. "done": already wrapped (ticks can change). */
    state: "ready" | "early" | "done";
    /** "Fri 22 Nov, 7pm", when it's "early". */
    starts_label: string | null;
    people: (BillPerson & { note: string; ticked: boolean; walk_in: boolean })[];
  } | null;
  /** People who came, for adding a bill. */
  came: BillPerson[];
  /** The plan's currency: every bill on a plan is in one. Missing (older servers): AUD. */
  currency?: string;
  /** True once there's a bill or receipt, so the currency can't change. */
  currency_locked?: boolean;
  /** A new bill can be a wheel spin. False on hosted plans (ARV-45). Missing (older servers): true. */
  spin?: boolean;
  /** "4 of 6 settled": counts only. */
  settled: { done: number; of: number };
  /** Everyone's square: the moment, with Dibby's line. */
  all_square: string | null;
  /** A private note for the payer about who still owes ("Sam hasn't paid yet"), or null. */
  payer_note: string | null;
  /** Bills you owe on (not netted). */
  owe: {
    bill_id: string;
    title: string;
    payer: string;
    amount_cents: number;
    amount: string;
    status: "owed" | "says_paid";
    pay: PayTo | null;
    /** A gentle private reminder once it's been a while. */
    reminder: string | null;
    /** The receipt it was split from (ARV-33). Load it with the app's sign-in. */
    receipt_url: string | null;
  }[];
  /** You and someone each owe each other: one payment instead of two (ARV-25). */
  net: {
    with_id: string;
    with: string;
    /** Positive: you pay them. Negative: they pay you. Zero: square. */
    net_cents: number;
    amount: string;
    lines: { text: string; amount: string; minus: boolean }[];
    pay: PayTo | null;
  }[];
  /** Bills you paid. */
  paid: {
    bill_id: string;
    title: string;
    total: string;
    total_cents: number;
    square: number;
    of: number;
    shares: (BillPerson & {
      amount_cents: number;
      amount: string;
      status: "owed" | "says_paid" | "confirmed";
      /** "Says they've paid $12, net of the $8 you owed them". */
      note: string;
      /** No app or device (came last minute): the payer marks them paid. */
      mark_for_them: boolean;
    })[];
    receipt_url: string | null;
  }[];
  /** Spin the wheel: waiting on people to opt in, then the payer spins. */
  spins: {
    bill_id: string;
    title: string;
    total: string;
    payer: string;
    entrants: string[];
    in: boolean;
    is_payer: boolean;
  }[];
  /** Spun: newest first. */
  spun: { bill_id: string; title: string; names: string[]; loser_index: number; loser: string; amount: string }[];
  /** The wheel record: who's lost and how often. */
  tally: (BillPerson & { you: boolean; line: string; badge: "Cursed" | "Unlucky" | "Charmed" | null })[];
  /** Receipts still being tapped (ARV-33). Who tapped what is only for the payer. */
  receipts: {
    id: string;
    title: string;
    payer: string;
    is_payer: boolean;
    photo_url: string | null;
    total_cents: number | null;
    read_ok: boolean;
    items: { id: string; name: string; cents: number; count: number; mine: boolean; who?: BillPerson[] }[];
  }[];
}

/** `POST /api/v1/plans/:slug/bills`. Answers with `BillsDetail`, or `{ error }`. */
export type BillsAction =
  | { action: "wrap"; came: string[]; walk_ins?: string[]; next: "bills" | "none" }
  | {
      action: "add";
      title: string;
      /** Dollars, "186.00". */
      total: string;
      mode: "even" | "exclude" | "amount" | "percent" | "roulette";
      /** mode "exclude": who's on it. */
      on?: string[];
      /** mode "amount": dollars per member id. mode "percent": percent per member id. */
      parts?: Record<string, string>;
      payid?: string;
      /** How `payid` is paid (`@dibs/shared/pay-methods`). Missing: PayID. */
      pay_method?: string;
      /** The plan's first bill picks the currency (`@dibs/shared/currencies`). Ignored after that. Missing: AUD. */
      currency?: string;
    }
  | { action: "says_paid"; bill_id: string }
  | { action: "confirm"; bill_id: string; member_id: string }
  | { action: "settle_net"; with: string }
  | { action: "toggle_spin"; bill_id: string }
  | { action: "spin"; bill_id: string }
  | { action: "receipt_tap"; receipt_id: string; item_id: string }
  | { action: "receipt_add"; receipt_id: string; name: string; price: string }
  | { action: "receipt_edit"; receipt_id: string; item_id: string; name: string; price: string }
  | { action: "receipt_remove"; receipt_id: string; item_id: string }
  | { action: "receipt_total"; receipt_id: string; total: string }
  | { action: "receipt_split"; receipt_id: string }
  | { action: "receipt_discard"; receipt_id: string };
