/**
 * The inbox (P-ARV-4): updates from the team, and one thread per piece of feedback, each with a
 * status the person can follow. Accounts only. Rules live here so the routes, the web's server
 * actions and /admin all agree; API shapes live here too, add-only like api.ts (old app
 * versions stay installed).
 *
 * Dibby (the AI) never reads or answers the inbox: nothing here goes to the AI.
 */

export const FEEDBACK_KINDS = ["bug", "idea", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_STATUSES = ["received", "looking", "planned", "fixed", "closed"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/** What the person sees on the chip. */
export const STATUS_LABEL: Record<FeedbackStatus, string> = {
  received: "Received",
  looking: "Looking into it",
  planned: "Planned",
  fixed: "Fixed",
  closed: "Closed",
};

export const KIND_LABEL: Record<FeedbackKind, string> = { bug: "Bug", idea: "Idea", other: "Something else" };

/** Fixed and Closed sit in the Done group at the bottom of the list. */
export const isDone = (s: FeedbackStatus) => s === "fixed" || s === "closed";

export const MAX_BODY = 2000;
export const MAX_TITLE = 80;
/** Messages a person can send across the inbox in an hour. */
export const HOURLY_LIMIT = 20;
/** Screenshots per message (ARV-123). */
export const MAX_PHOTOS = 3;
/** One screenshot's size limit: under Vercel's 4.5 MB request cap, and the bucket's. */
export const MAX_SHOT_BYTES = 4 * 1024 * 1024;

/** The screenshots a person attached: their own uploads only, at most MAX_PHOTOS, no repeats. */
export function cleanPhotos(v: unknown, userId: string): string[] {
  if (!Array.isArray(v)) return [];
  const mine = new RegExp(`^${userId}/[0-9a-f-]{36}\\.(jpg|png)$`);
  return [...new Set(v.filter((x): x is string => typeof x === "string" && mine.test(x)))].slice(0, MAX_PHOTOS);
}

export const isKind = (v: unknown): v is FeedbackKind => typeof v === "string" && (FEEDBACK_KINDS as readonly string[]).includes(v);
export const isStatus = (v: unknown): v is FeedbackStatus => typeof v === "string" && (FEEDBACK_STATUSES as readonly string[]).includes(v);

/**
 * A message body: trimmed, line breaks kept (feedback is often a list of steps), runs of blank
 * lines squashed to one, and cut to MAX_BODY. Empty means nothing worth sending.
 */
export function cleanBody(v: unknown): string {
  if (typeof v !== "string") return "";
  return v
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_BODY)
    .trim();
}

/** A thread's title: its first line, cut at a word near MAX_TITLE. Ee can rename it in admin. */
export function titleFrom(body: string): string {
  const first = body.split("\n").find((l) => l.trim())?.trim() ?? "";
  if (first.length <= MAX_TITLE) return first;
  const cut = first.slice(0, MAX_TITLE - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > MAX_TITLE / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** Device details sent with each message, shown to Ee only. Unknown or oversized fields are dropped. */
export interface FeedbackContext {
  platform?: "ios" | "android" | "web";
  app_version?: string;
  os?: string;
  device?: string;
  screen?: string;
}

export function cleanContext(v: unknown): FeedbackContext {
  if (!v || typeof v !== "object") return {};
  const o = v as Record<string, unknown>;
  const str = (x: unknown, max: number) => (typeof x === "string" && x.trim() ? x.trim().slice(0, max) : undefined);
  const out: FeedbackContext = {};
  if (o.platform === "ios" || o.platform === "android" || o.platform === "web") out.platform = o.platform;
  const app = str(o.app_version, 20);
  const os = str(o.os, 40);
  const device = str(o.device, 60);
  const screen = str(o.screen, 80);
  if (app) out.app_version = app;
  if (os) out.os = os;
  if (device) out.device = device;
  if (screen) out.screen = screen;
  return out;
}

/** Who wrote a message. `system` is a status-change line ("Ee moved this to Planned"). */
export type MessageFrom = "person" | "team" | "system";

/**
 * The status after someone writes in a thread. A person replying to Fixed or Closed reopens it
 * (they're saying it isn't done); anything else leaves the status alone.
 */
export function statusAfterMessage(status: FeedbackStatus, from: MessageFrom): FeedbackStatus {
  return from === "person" && isDone(status) ? "looking" : status;
}

/** The line a status change adds to the thread. */
export function statusLine(to: FeedbackStatus, by: string, fixedIn?: string | null): string {
  if (to === "fixed" && fixedIn) return `${by} marked this fixed in “${fixedIn}”`;
  if (to === "received") return `${by} moved this back to Received`;
  return `${by} moved this to ${STATUS_LABEL[to]}`;
}

/**
 * Which posted updates someone sees: everything posted since they first opened the inbox, plus
 * the latest one from before, so a new account gets the welcome and the current update, not the
 * whole back catalogue. Newest first.
 */
export function visibleUpdates<T extends { posted_at: string }>(updates: T[], firstSeenAt: string): T[] {
  const sorted = [...updates].sort((a, b) => b.posted_at.localeCompare(a.posted_at));
  const since = sorted.filter((u) => u.posted_at >= firstSeenAt);
  const before = sorted.find((u) => u.posted_at < firstSeenAt);
  return before ? [...since, before] : since;
}

/** A thread is unread when the team (or a status change) wrote after the person last looked. */
export const threadUnread = (t: { last_team_at: string | null; last_read_at: string | null }) =>
  Boolean(t.last_team_at && (!t.last_read_at || t.last_team_at > t.last_read_at));

export const updatesUnread = (updates: { posted_at: string }[], readAt: string | null) =>
  updates.filter((u) => !readAt || u.posted_at > readAt).length;

/** Threads in list order: open ones by latest activity, then Done ones by latest activity. */
export function sortThreads<T extends { status: FeedbackStatus; last_message_at: string }>(threads: T[]): T[] {
  return [...threads].sort((a, b) => Number(isDone(a.status)) - Number(isDone(b.status)) || b.last_message_at.localeCompare(a.last_message_at));
}

// ---------- API shapes (add fields, never rename or remove) ----------

/** A posted release note, as a card in Updates. */
export interface InboxUpdate {
  id: string;
  title: string;
  markdown: string;
  posted_at: string;
  unread: boolean;
}

export interface FeedbackThreadSummary {
  id: string;
  kind: FeedbackKind;
  title: string;
  status: FeedbackStatus;
  /** The latest message, cut short, for the list row. */
  preview: string;
  last_message_at: string;
  unread: boolean;
}

export interface InboxMessage {
  id: string;
  from: MessageFrom;
  /** "Ee" for team replies and status lines; null for the person's own. */
  author: string | null;
  body: string;
  created_at: string;
  /** The update this message replies to, if any. */
  reply_to_update: string | null;
  /** Screenshots, as paths for `GET /api/v1/inbox/shots?path=…` (only the sender can load them). */
  photos?: string[];
}

/** `GET /api/v1/inbox` */
export interface InboxResponse {
  updates: InboxUpdate[];
  threads: FeedbackThreadSummary[];
  /** Unread updates plus unread threads: the dot on the pinned row. */
  unread: number;
}

/** `GET /api/v1/inbox/:id`, and the reply to sending feedback or a message. */
export interface FeedbackThread {
  thread: FeedbackThreadSummary;
  messages: InboxMessage[];
}
