/**
 * The inbox (P-ARV-4): updates from the team, and one thread per piece of feedback, each with a
 * status the person can follow. Accounts only. Rules live here so the routes, the web's server
 * actions and /admin all agree; API shapes live here too, add-only like api.ts (old app
 * versions stay installed).
 *
 * Dibby (the AI) never reads or answers the inbox: nothing here goes to the AI.
 */

import type { PublicRequest, UpdateReactions } from "./community";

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
  /** The What's new cards for this update. Older servers leave it out; derive with `whatsNewCards`. */
  features?: WhatsNewFeature[];
  /** The App Store version these features need, e.g. "1.1.0". Null when it all arrives over the air. */
  min_app_version?: string | null;
  /** The app version this update is about ("1.3.0"), shown on its card. Null when it isn't set. */
  version?: string | null;
  /** Everyone's reactions and yours. Older servers leave it out: then there's no reaction bar. */
  reactions?: UpdateReactions;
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
  /** Feature requests Ee has put up for votes, most votes first. Older servers leave it out. */
  requests?: PublicRequest[];
}

/** `GET /api/v1/inbox/:id`, and the reply to sending feedback or a message. */
export interface FeedbackThread {
  thread: FeedbackThreadSummary;
  messages: InboxMessage[];
}

// ---------- What's new (P-ARV-4): the cards the app shows once, when an update is posted ----------

/** Built-in pictures for a What's new card: a UI piece drawn by the app, zoomed in. */
export const WHATS_NEW_ART = ["days", "calendar", "feedback"] as const;
export type WhatsNewArt = (typeof WHATS_NEW_ART)[number];

export interface WhatsNewFeature {
  title: string;
  body: string;
  /** Where "Try it" goes: a path in the app ("/inbox/new") or an https link. "/" or none means just close. */
  link?: string;
  /** A built-in picture. Without one the card shows `icon` large. */
  art?: WhatsNewArt;
  /** A Remix Icon name without the "ri-" ("calendar-check-line"). */
  icon?: string;
}

const MAX_FEATURES = 5;

/** Keeps the cards that make sense: a title and a body, short enough for a card, at most five. */
export function cleanFeatures(v: unknown): WhatsNewFeature[] {
  if (!Array.isArray(v)) return [];
  const out: WhatsNewFeature[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title.trim().slice(0, 60) : "";
    const body = typeof o.body === "string" ? o.body.trim().slice(0, 240) : "";
    if (!title || !body) continue;
    const f: WhatsNewFeature = { title, body };
    if (typeof o.link === "string" && (/^\/[\w\-/?=&%.]*$/.test(o.link) || /^https:\/\/\S+$/.test(o.link))) f.link = o.link;
    if (typeof o.art === "string" && (WHATS_NEW_ART as readonly string[]).includes(o.art)) f.art = o.art as WhatsNewArt;
    if (typeof o.icon === "string" && /^[a-z0-9-]{2,40}$/.test(o.icon)) f.icon = o.icon;
    out.push(f);
    if (out.length === MAX_FEATURES) break;
  }
  return out;
}

/** Plain text from a line of markdown: no bold, links keep their words. */
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^\s*([-*]|\d+\.)\s+/, "").trim();

/**
 * The cards for an update: its own `features` when it has them, otherwise one per `##` section
 * (the heading, and the first paragraph under it), or the whole note as one card.
 */
export function whatsNewCards(u: Pick<InboxUpdate, "title" | "markdown" | "features">): WhatsNewFeature[] {
  const own = cleanFeatures(u.features);
  if (own.length) return own;
  const cards: WhatsNewFeature[] = [];
  const sections = u.markdown.replace(/\r\n?/g, "\n").split(/^##\s+/m).slice(1);
  for (const sec of sections) {
    const [head = "", ...rest] = sec.split("\n");
    const para = rest.join("\n").split(/\n{2,}/).map((b) => b.split("\n").filter((l) => l.trim() && !/^!\[/.test(l.trim())).map(plain).join(" ")).find(Boolean);
    if (head.trim() && para) cards.push({ title: plain(head).slice(0, 60), body: para.slice(0, 240) });
    if (cards.length === MAX_FEATURES) break;
  }
  if (cards.length) return cards;
  const first = u.markdown.split(/\n{2,}/).map((b) => plain(b.replace(/^#+\s+.*$/m, "").replace(/\n/g, " "))).find(Boolean);
  return [{ title: u.title.slice(0, 60), body: (first ?? "").slice(0, 240) || "Have a look in Updates." }];
}

/** Compares "1.10.0" and "1.9.2" by number. Missing parts count as 0; anything odd compares equal. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => (/^\d+(\.\d+){0,3}$/.test(v.trim()) ? v.trim().split(".").map(Number) : null);
  const x = parts(a);
  const y = parts(b);
  if (!x || !y) return 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** True when the installed app is older than what an update's features need (so: update from the store). */
export function needsStoreUpdate(installed: string | null | undefined, min: string | null | undefined): boolean {
  if (!installed || !min) return false;
  return compareVersions(installed, min) < 0;
}

/**
 * Which update gets the What's new sheet: the newest unread one posted in the last 30 days that
 * this phone hasn't shown yet. One at a time, never a backlog.
 */
export function whatsNewToShow<T extends Pick<InboxUpdate, "id" | "posted_at" | "unread">>(updates: T[], seen: string[], now = Date.now()): T | null {
  const fresh = (u: T) => now - Date.parse(u.posted_at) < 30 * 86_400_000;
  const newest = [...updates].sort((a, b) => b.posted_at.localeCompare(a.posted_at))[0];
  return newest && newest.unread && fresh(newest) && !seen.includes(newest.id) ? newest : null;
}

/**
 * A picture or short clip in an update: a line that's only `![alt](url)`. Only our own site's
 * files show (`https://dibby.social/…`), so a note can never pull in an image from elsewhere.
 * Put them in `apps/web/public/updates/`. GIFs play in the app, on the web and in email.
 */
export function updateImage(line: string): { alt: string; url: string } | null {
  const m = line.trim().match(/^!\[([^\]]*)\]\((\S+?)\)$/);
  if (!m) return null;
  let url: URL;
  try {
    url = new URL(m[2]!);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !/^(www\.)?dibby\.social$/.test(url.hostname)) return null;
  return { alt: m[1]!.trim(), url: url.toString() };
}
