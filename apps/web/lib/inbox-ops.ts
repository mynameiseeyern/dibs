import "server-only";
import { FILTERED_NOTE, isFiltered } from "@dibs/shared/moderation";
import {
  cleanBody,
  cleanContext,
  cleanPhotos,
  MAX_SHOT_BYTES,
  HOURLY_LIMIT,
  isKind,
  isStatus,
  sortThreads,
  statusAfterMessage,
  statusLine,
  threadUnread,
  titleFrom,
  updatesUnread,
  visibleUpdates,
  whatsNewCards,
  STATUS_LABEL,
  type FeedbackStatus,
  type FeedbackThread,
  type FeedbackThreadSummary,
  type InboxMessage,
  type InboxResponse,
  type InboxUpdate,
} from "@dibs/shared/inbox";
import { publicRequests, reactionsFor } from "./community";
import { inbox, type MessageRow, type ThreadRow } from "./inbox";
import { pushToUsers } from "./push";
import { store } from "./store";

/**
 * What the inbox routes (and later the web's server actions and /admin) do, with the rules from
 * @dibs/shared/inbox. Every person-facing call takes the signed-in account's id and checks the
 * thread is theirs: the store uses the service key, so this is the gate.
 */

/** The name on team replies and status lines. */
/** Who replies are signed by in Updates (people see Dibby's face with it). */
export const TEAM_NAME = process.env.INBOX_TEAM_NAME?.trim() || "Dibby";

/** What the inbox is called (ARV-124): push titles, the pinned row, the screen. */
export const INBOX_NAME = "Updates";

/** A reply or a status change pushes to the person's phones (ARV-121). Updates never push. */
function pushTo(t: ThreadRow, body: string) {
  pushToUsers(store, [t.user_id], { title: INBOX_NAME, body, url: `/inbox/${t.id}` });
}

export class InboxError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

const PREVIEW = 120;
const preview = (m: MessageRow | undefined) => {
  if (!m) return "";
  const line = m.body.replace(/\s+/g, " ").trim();
  return line.length > PREVIEW ? `${line.slice(0, PREVIEW - 1)}…` : line;
};

function summary(t: ThreadRow, last: MessageRow | undefined): FeedbackThreadSummary {
  return {
    id: t.id,
    kind: t.kind,
    title: t.title,
    status: t.status,
    preview: preview(last),
    last_message_at: t.last_message_at,
    unread: threadUnread(t),
  };
}

const toMessage = (m: MessageRow): InboxMessage => ({
  id: m.id,
  from: m.from,
  author: m.from === "person" ? null : TEAM_NAME,
  body: m.body,
  created_at: m.created_at,
  reply_to_update: m.reply_to_update,
  photos: m.photo_paths,
});

/** The whole inbox: updates they can see, and their threads with open ones first. */
export async function loadInbox(userId: string): Promise<InboxResponse> {
  const [person, updates, threads] = await Promise.all([inbox.person(userId), inbox.listUpdates(), inbox.threadsFor(userId)]);
  const visible = visibleUpdates(updates, person.first_seen_at);
  const last = await inbox.lastMessages(threads.map((t) => t.id));
  const list = sortThreads(threads).map((t) => summary(t, last.get(t.id)));
  // Reactions and requests are extras (0043): if they can't load, Updates still does.
  const [reactions, requests] = await Promise.all([
    reactionsFor(userId, visible.map((u) => u.note_id)).catch((e) => (console.error("[inbox] reactions", e), null)),
    publicRequests(userId).catch((e) => (console.error("[inbox] requests", e), null)),
  ]);
  return {
    updates: visible.map((u) => ({
      id: u.note_id,
      title: u.title,
      markdown: u.markdown,
      posted_at: u.posted_at,
      unread: !person.updates_read_at || u.posted_at > person.updates_read_at,
      features: whatsNewCards({ title: u.title, markdown: u.markdown, features: u.features as InboxUpdate["features"] }),
      min_app_version: u.min_app_version ?? null,
      version: u.app_version ?? u.min_app_version ?? null,
      ...(reactions ? { reactions: reactions.get(u.note_id) } : {}),
    })),
    threads: list,
    ...(requests ? { requests } : {}),
    unread: updatesUnread(visible, person.updates_read_at) + list.filter((t) => t.unread).length,
  };
}

async function ownThread(userId: string, threadId: string): Promise<ThreadRow> {
  const t = await inbox.getThread(threadId);
  // Someone else's thread looks the same as one that doesn't exist.
  if (!t || t.user_id !== userId) throw new InboxError("Couldn't find that.", 404);
  return t;
}

async function threadView(t: ThreadRow): Promise<FeedbackThread> {
  const messages = await inbox.messages(t.id);
  return { thread: summary(t, messages.at(-1)), messages: messages.map(toMessage) };
}

/** One thread with its messages. Opening it counts as reading it. */
export async function loadThread(userId: string, threadId: string): Promise<FeedbackThread> {
  const t = await ownThread(userId, threadId);
  if (threadUnread(t)) {
    const at = new Date().toISOString();
    await inbox.updateThread(t.id, { last_read_at: at });
    t.last_read_at = at;
  }
  return threadView(t);
}

/** Checks a person's message before it's saved: something to say, nothing filtered, under the hourly limit. */
async function checkPersonMessage(userId: string, raw: unknown): Promise<string> {
  const body = cleanBody(raw);
  if (!body) throw new InboxError("Write something first.", 400);
  if (isFiltered(body)) throw new InboxError(FILTERED_NOTE, 400);
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  if ((await inbox.sentSince(userId, hourAgo)) >= HOURLY_LIMIT) throw new InboxError("That's a lot in an hour. Give it a bit and try again.", 429);
  return body;
}

/** New feedback: a new thread, status Received. `reply_to_update` when it started from an update's Reply. */
export async function sendFeedback(userId: string, input: Record<string, unknown>): Promise<FeedbackThread> {
  const kind = isKind(input.kind) ? input.kind : input.reply_to_update ? "other" : null;
  if (!kind) throw new InboxError("Pick bug, idea or something else.", 400);
  const body = await checkPersonMessage(userId, input.body);
  const update = typeof input.reply_to_update === "string" ? await inbox.getUpdate(input.reply_to_update) : null;
  const replyTo = update?.note_id ?? null;
  const title = update ? titleFrom(`Re: ${update.title}`) : titleFrom(body);
  const { thread } = await inbox.createThread(
    { userId, kind, title },
    { from: "person", user_id: userId, body, context: cleanContext(input.context), reply_to_update: replyTo, photo_paths: cleanPhotos(input.photos, userId) },
  );
  return threadView(thread);
}

/** A person's message in their own thread. Replying to something Fixed or Closed reopens it. */
export async function sendMessage(userId: string, threadId: string, input: Record<string, unknown>): Promise<FeedbackThread> {
  const t = await ownThread(userId, threadId);
  const body = await checkPersonMessage(userId, input.body);
  const status = statusAfterMessage(t.status, "person");
  await inbox.addMessage(
    t.id,
    { from: "person", user_id: userId, body, context: cleanContext(input.context), reply_to_update: null, photo_paths: cleanPhotos(input.photos, userId) },
    { needs_reply: true, ...(status !== t.status ? { status } : {}) },
  );
  return threadView((await inbox.getThread(t.id))!);
}

/**
 * A screenshot, before the message that carries it: JPEG or PNG (checked by its first bytes, not
 * what it says it is), at most MAX_SHOT_BYTES. Counts towards the hourly limit like a message would.
 */
export async function saveShot(userId: string, file: unknown): Promise<string> {
  if (!(file instanceof Blob) || file.size === 0) throw new InboxError("No screenshot came through. Try again.", 400);
  if (file.size > MAX_SHOT_BYTES) throw new InboxError("That screenshot's too big. Try a smaller one.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (!jpeg && !png) throw new InboxError("That doesn't look like a screenshot.", 415);
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  if ((await inbox.sentSince(userId, hourAgo)) >= HOURLY_LIMIT) throw new InboxError("That's a lot in an hour. Give it a bit and try again.", 429);
  return inbox.saveShot(userId, bytes, png ? "image/png" : "image/jpeg");
}

/** A screenshot for the person who sent it. Anyone else gets the same as a missing one. */
export async function ownShot(userId: string, path: string) {
  if (!cleanPhotos([path], userId).length) return null;
  return inbox.shot(path);
}

/** `{ updates: true }` marks Updates read. Threads are read by opening them. */
export async function markUpdatesRead(userId: string): Promise<void> {
  await inbox.person(userId);
  await inbox.markUpdatesRead(userId, new Date().toISOString());
}

// ---------- Team side, for /admin/inbox (ARV-120). Callers check isAdmin() first. ----------

/** A reply from the team. Clears the needs-reply flag and lights the person's unread dot. */
export async function teamReply(threadId: string, raw: unknown): Promise<MessageRow> {
  const t = await inbox.getThread(threadId);
  if (!t) throw new InboxError("Couldn't find that thread.", 404);
  const body = cleanBody(raw);
  if (!body) throw new InboxError("Write something first.", 400);
  const at = new Date().toISOString();
  const message = await inbox.addMessage(t.id, { from: "team", user_id: null, body, context: {}, reply_to_update: null }, { needs_reply: false, last_team_at: at });
  pushTo(t, `${TEAM_NAME}: ${body}`);
  return message;
}

/**
 * A note from the team that starts its own thread: a moderation decision (statement of reasons,
 * EU DSA Art 17) or what happened to someone's report (Art 16(5)). Closed, so it doesn't sit in
 * the to-reply list; replying reopens it like any thread, which is how people appeal.
 */
export async function teamNotice(userId: string, notice: { title: string; body: string }): Promise<void> {
  const { thread } = await inbox.createThread(
    { userId, kind: "other", title: titleFrom(notice.title) },
    { from: "team", user_id: null, body: notice.body, context: {}, reply_to_update: null },
  );
  await inbox.updateThread(thread.id, { status: "closed", needs_reply: false, last_team_at: thread.created_at });
  pushTo(thread, `${TEAM_NAME}: ${notice.title}`);
}

/** Moves a thread's status, with a line in the thread the person sees. `fixedIn` is an update's note id. */
export async function setStatus(threadId: string, to: unknown, fixedIn?: string | null): Promise<void> {
  if (!isStatus(to)) throw new InboxError("That's not a status.", 400);
  const t = await inbox.getThread(threadId);
  if (!t) throw new InboxError("Couldn't find that thread.", 404);
  if (t.status === to) return;
  const update = to === "fixed" && fixedIn ? await inbox.getUpdate(fixedIn) : null;
  const at = new Date().toISOString();
  const line = statusLine(to as FeedbackStatus, TEAM_NAME, update?.title);
  await inbox.addMessage(
    t.id,
    { from: "system", user_id: null, body: line, context: {}, reply_to_update: null },
    { status: to, last_team_at: at, ...(to === "fixed" ? { fixed_in: update?.note_id ?? null } : {}) },
  );
  pushTo(t, `${t.title}: ${STATUS_LABEL[to as FeedbackStatus]}`);
}

/** Ee's own flags in /admin/inbox: needs reply, a tag, a better title. Nothing the person sees changes but the title. */
export async function updateThreadAdmin(threadId: string, patch: { needs_reply?: boolean; tag?: string | null; title?: string }): Promise<void> {
  const t = await inbox.getThread(threadId);
  if (!t) throw new InboxError("Couldn't find that thread.", 404);
  const title = patch.title === undefined ? undefined : titleFrom(cleanBody(patch.title));
  if (title === "") throw new InboxError("Give it a title.", 400);
  await inbox.updateThread(t.id, {
    ...(patch.needs_reply === undefined ? {} : { needs_reply: patch.needs_reply }),
    ...(patch.tag === undefined ? {} : { tag: patch.tag?.trim().slice(0, 30) || null }),
    ...(title === undefined ? {} : { title }),
  });
}
