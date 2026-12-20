// Ask Dibby (Linear P-ARV-8): one request, one answer on its own screen, instead of a chat with
// Dibby. Nothing goes in the plan's chat until the asker takes the answer's action; then one line
// logs what Dibby did and who asked. These are the rules both the server and the app go by.

import type { PlanStatus } from "./types";

/** The requests Dibby takes. Free text rides along with any of them. */
export const ASK_KINDS = ["spots", "pick", "catch_up", "know", "share"] as const;
export type AskKind = (typeof ASK_KINDS)[number];

/**
 * The requests app versions before ARV-166 know how to show. The menu only offers the newer ones
 * to clients that ask for them (`?v=2`), so an installed old app never gets a pill it can't draw.
 */
export const FIRST_KINDS: readonly AskKind[] = ["spots", "pick", "catch_up"];

/** Ways to nudge an answer without starting a conversation. Each one re-runs the request. */
export const REFINES = ["cheaper", "closer", "different", "again", "shorter", "funnier"] as const;
export type Refine = (typeof REFINES)[number];

/** What each refine chip says, and what it adds to the ask. */
export const REFINE_COPY: Record<Refine, { label: string; ask: string }> = {
  cheaper: { label: "Cheaper", ask: "cheaper" },
  closer: { label: "Closer", ask: "closer by" },
  different: { label: "Different vibe", ask: "a different kind of place" },
  again: { label: "Try again", ask: "" },
  shorter: { label: "Shorter", ask: "shorter" },
  funnier: { label: "Funnier", ask: "funnier" },
};

/** Which refine chips go under each kind's answer. */
export const REFINES_FOR: Record<AskKind, readonly Refine[]> = {
  spots: ["cheaper", "closer", "different", "again"],
  pick: ["again"],
  catch_up: [],
  know: [],
  share: ["shorter", "funnier", "again"],
};

export interface AskState {
  status: PlanStatus;
  /** Places on the vote. */
  options: number;
  /** The plan's vote has room for more (at most 8). */
  room: boolean;
  /** The client can show the requests added in ARV-166. Old app versions can't. */
  v2?: boolean;
}

/**
 * The requests that make sense where the plan's at, best first, so every stage has a few
 * (ARV-166). While voting: pick for us once there are two places to pick between, find spots
 * while there's room, then a catch-up and the group chat message. Locked: what you need to know,
 * the group chat message, a catch-up. Wrapped up: a catch-up. Called off: nothing.
 */
export function asksFor(s: AskState): AskKind[] {
  if (s.status === "cancelled") return [];
  let out: AskKind[] = [];
  if (s.status === "voting") {
    if (s.options >= 2) out.push("pick");
    if (s.room) out.push("spots");
    // With nothing on the vote yet, finding spots is the obvious first ask.
    if (s.options < 2) out.sort((a, b) => (a === "spots" ? -1 : b === "spots" ? 1 : 0));
    out.push("catch_up", "share");
  } else if (s.status === "locked") {
    out.push("know", "share", "catch_up");
  } else {
    out.push("catch_up");
  }
  if (!s.v2) out = out.filter((k) => FIRST_KINDS.includes(k));
  return out;
}

/** The suggestion's label on the ask screen. */
export const ASK_COPY: Record<AskKind, { label: string; hint: string }> = {
  spots: { label: "Find spots", hint: "Three places that fit the plan" },
  pick: { label: "Pick for us", hint: "Dibby makes the call from the vote" },
  catch_up: { label: "Catch me up", hint: "Where the plan's at, in two lines" },
  know: { label: "What do I need to know?", hint: "When, where, who's coming and what to bring" },
  share: { label: "Make the group chat message", hint: "Something to drop in the chat with the link" },
};

/**
 * Who can ask: people taking part (going, or a host) with an account, the same people who can
 * post in the chat. Guests read along. Open question in ARV-157; this is the starting rule.
 */
export function canAsk(me: { access: "full" | "read" | "hidden"; hasAccount: boolean } | null): boolean {
  return Boolean(me && me.access === "full" && me.hasAccount);
}

/** Who can take each action. Adding places and voting are anyone taking part; locking is hosts. */
export function canAct(action: "add_spots" | "lock" | "vote", me: { access: "full" | "read" | "hidden"; host: boolean } | null): boolean {
  if (!me || me.access !== "full") return false;
  return action === "lock" ? me.host : true;
}

/** The ask that goes to Dibby: the request, what they typed, and any refine chips, in that order. */
export function askText(kind: AskKind, typed: string, refines: readonly Refine[] = []): string {
  const base = typed.replace(/\s+/g, " ").trim().slice(0, 300);
  const extra = refines.map((r) => REFINE_COPY[r].ask).filter(Boolean);
  const lead = { spots: "more places", pick: "pick one for us", catch_up: "catch me up", know: "what do I need to know", share: "write the group chat message" }[kind];
  return [base || lead, ...extra].join(", ");
}

/** The line that logs what Dibby did, under the asker's first name. */
export function logLine(done: { kind: "added"; names: string[] } | { kind: "locked"; name: string }, asker: string): string {
  const who = asker.trim().split(/\s+/)[0] || "someone";
  if (done.kind === "locked") return `Dibby picked ${done.name} and it's locked in · asked by ${who}`;
  const n = done.names;
  const list = n.length <= 1 ? (n[0] ?? "a spot") : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`;
  return `Dibby added ${list} to the vote · asked by ${who}`;
}

/** The ask text a chat message carries once @dibby is taken off it ("@dibby cheap ramen" → "cheap ramen"). */
export const withoutTag = (body: string) => body.replace(/(^|\s)@dibby\b[,:]?/gi, " ").replace(/\s+/g, " ").trim().slice(0, 300);

export interface AskLogLine {
  id: string;
  line: string;
  at: string;
}

/**
 * What Dibby did on this plan from Ask Dibby, newest first: its lines tagged `{ k: "ask" }`.
 * Only acted-on requests ever post one, so this is the whole log.
 */
export function askLog(messages: { id: string; kind: string; body: string; template: unknown; created_at: string }[], max = 3): AskLogLine[] {
  return messages
    .filter((m) => m.kind === "dibby" && m.template && typeof m.template === "object" && (m.template as { k?: unknown }).k === "ask")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, max)
    .map((m) => ({ id: m.id, line: m.body, at: m.created_at }));
}

/** New chat messages since you last looked before the plan offers Dibby's catch-up. */
export const CATCH_UP_AFTER = 5;

/** A request named in a link (`?kind=spots`), if it's one Dibby takes. */
export const askKindOf = (raw: unknown): AskKind | null => ((ASK_KINDS as readonly unknown[]).includes(raw) ? (raw as AskKind) : null);
