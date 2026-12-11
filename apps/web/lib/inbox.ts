import "server-only";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { FeedbackContext, FeedbackKind, FeedbackStatus, MessageFrom } from "@dibs/shared/inbox";

/**
 * Inbox data (P-ARV-4): posted updates, feedback threads and their messages. Kept apart from
 * lib/store, like lib/crews.ts, so inbox work doesn't touch the main store files.
 * Supabase with the service key when it's set up, in memory otherwise.
 * The service key skips row-level security: lib/inbox-ops.ts checks who owns a thread first.
 * Account deletion needs nothing here: every table cascades from auth.users.
 */

export interface UpdateRow {
  note_id: string;
  title: string;
  markdown: string;
  posted_at: string;
  /** What's new cards (0036). Missing before that migration, or on updates posted from /admin. */
  features?: unknown;
  /** The App Store version the features need (0036). */
  min_app_version?: string | null;
  /** The app version this update is about (0043). */
  app_version?: string | null;
}
export interface PersonRow {
  user_id: string;
  first_seen_at: string;
  updates_read_at: string | null;
}
export interface ThreadRow {
  id: string;
  user_id: string;
  kind: FeedbackKind;
  title: string;
  status: FeedbackStatus;
  needs_reply: boolean;
  fixed_in: string | null;
  tag: string | null;
  linear_url: string | null;
  last_message_at: string;
  last_team_at: string | null;
  last_read_at: string | null;
  created_at: string;
}
export interface MessageRow {
  id: string;
  thread_id: string;
  from: MessageFrom;
  user_id: string | null;
  body: string;
  photo_paths: string[];
  context: FeedbackContext;
  reply_to_update: string | null;
  created_at: string;
}
export type NewMessage = Pick<MessageRow, "from" | "user_id" | "body" | "context" | "reply_to_update"> & { photo_paths?: string[] };
export type ThreadPatch = Partial<Pick<ThreadRow, "title" | "status" | "needs_reply" | "fixed_in" | "tag" | "linear_url" | "last_message_at" | "last_team_at" | "last_read_at">>;

export interface InboxStore {
  /** Their inbox row, made the first time they open it. */
  person(userId: string): Promise<PersonRow>;
  markUpdatesRead(userId: string, at: string): Promise<void>;
  /** Every posted update, newest first. A handful a month, so no paging. */
  listUpdates(): Promise<UpdateRow[]>;
  getUpdate(noteId: string): Promise<UpdateRow | null>;
  /** Posts a release note. False if that note was already posted (safe to run again). */
  postUpdate(u: Omit<UpdateRow, "posted_at">): Promise<boolean>;

  threadsFor(userId: string): Promise<ThreadRow[]>;
  getThread(id: string): Promise<ThreadRow | null>;
  /** Each thread's latest message, for list previews. */
  lastMessages(threadIds: string[]): Promise<Map<string, MessageRow>>;
  messages(threadId: string): Promise<MessageRow[]>;
  createThread(t: { userId: string; kind: FeedbackKind; title: string }, first: NewMessage): Promise<{ thread: ThreadRow; message: MessageRow }>;
  /** Adds a message and applies the thread changes that go with it. */
  addMessage(threadId: string, m: NewMessage, patch: ThreadPatch): Promise<MessageRow>;
  updateThread(id: string, patch: ThreadPatch): Promise<void>;
  /** Messages this person has sent since a time, across every thread: the hourly limit. */
  sentSince(userId: string, since: string): Promise<number>;

  /** Every thread, newest activity first, for /admin/inbox. */
  listAllThreads(f: ThreadFilter): Promise<ThreadRow[]>;
  /** An account's email and when it was made, for /admin/inbox. Nulls in local demo mode. */
  account(userId: string): Promise<{ email: string | null; created_at: string | null }>;

  /** Saves a screenshot to their folder in private storage and hands back its path. */
  saveShot(userId: string, bytes: Uint8Array, type: "image/jpeg" | "image/png"): Promise<string>;
  /** A screenshot's bytes, for the routes that check who's asking first. */
  shot(path: string): Promise<{ bytes: Uint8Array; type: string } | null>;
}

const SHOT_BUCKET = "feedback-shots";

export interface ThreadFilter {
  needsReply?: boolean;
  kind?: FeedbackKind;
  status?: FeedbackStatus;
  limit?: number;
}

const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const now = () => new Date().toISOString();

// ---------- Supabase ----------

let client: SupabaseClient | null = null;
function admin(): SupabaseClient {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

const supabaseInbox: InboxStore = {
  async person(userId) {
    must(await admin().from("inbox_people").upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true }));
    return must(await admin().from("inbox_people").select("*").eq("user_id", userId).single()) as PersonRow;
  },
  async markUpdatesRead(userId, at) {
    must(await admin().from("inbox_people").update({ updates_read_at: at }).eq("user_id", userId));
  },
  async listUpdates() {
    return must(await admin().from("inbox_updates").select("*").order("posted_at", { ascending: false })) as UpdateRow[];
  },
  async getUpdate(noteId) {
    return must(await admin().from("inbox_updates").select("*").eq("note_id", noteId).maybeSingle()) as UpdateRow | null;
  },
  async postUpdate(u) {
    const rows = must(await admin().from("inbox_updates").upsert(u, { onConflict: "note_id", ignoreDuplicates: true }).select("note_id")) as unknown[];
    return rows.length > 0;
  },
  async threadsFor(userId) {
    return must(await admin().from("feedback_threads").select("*").eq("user_id", userId).order("last_message_at", { ascending: false })) as ThreadRow[];
  },
  async getThread(id) {
    if (!isUuid(id)) return null;
    return must(await admin().from("feedback_threads").select("*").eq("id", id).maybeSingle()) as ThreadRow | null;
  },
  async lastMessages(threadIds) {
    // One small query per thread: someone has a handful of threads, and this stays right however long each one gets.
    const rows = await Promise.all(
      threadIds.map(async (id) => must(await admin().from("feedback_messages").select("*").eq("thread_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle()) as MessageRow | null),
    );
    return new Map(rows.filter((m): m is MessageRow => Boolean(m)).map((m) => [m.thread_id, m]));
  },
  async messages(threadId) {
    return must(await admin().from("feedback_messages").select("*").eq("thread_id", threadId).order("created_at")) as MessageRow[];
  },
  async createThread({ userId, kind, title }, first) {
    const thread = must(await admin().from("feedback_threads").insert({ user_id: userId, kind, title }).select("*").single()) as ThreadRow;
    const added = await admin()
      .from("feedback_messages")
      .insert({ ...first, thread_id: thread.id })
      .select("*")
      .single();
    if (added.error) {
      await admin().from("feedback_threads").delete().eq("id", thread.id);
      throw new Error(added.error.message);
    }
    return { thread, message: added.data as MessageRow };
  },
  async addMessage(threadId, m, patch) {
    const message = must(await admin().from("feedback_messages").insert({ ...m, thread_id: threadId }).select("*").single()) as MessageRow;
    must(await admin().from("feedback_threads").update({ ...patch, last_message_at: message.created_at }).eq("id", threadId));
    return message;
  },
  async updateThread(id, patch) {
    must(await admin().from("feedback_threads").update(patch).eq("id", id));
  },
  async sentSince(userId, since) {
    const { count, error } = await admin()
      .from("feedback_messages")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("from", "person")
      .gte("created_at", since);
    if (error) throw new Error(error.message);
    return count ?? 0;
  },
  async listAllThreads(f) {
    let q = admin().from("feedback_threads").select("*").order("last_message_at", { ascending: false }).limit(f.limit ?? 100);
    if (f.needsReply) q = q.eq("needs_reply", true);
    if (f.kind) q = q.eq("kind", f.kind);
    if (f.status) q = q.eq("status", f.status);
    return must(await q) as ThreadRow[];
  },
  async account(userId) {
    const { data } = await admin().auth.admin.getUserById(userId);
    return { email: data.user?.email ?? null, created_at: data.user?.created_at ?? null };
  },
  async saveShot(userId, bytes, type) {
    const path = `${userId}/${randomUUID()}.${type === "image/png" ? "png" : "jpg"}`;
    const up = await admin().storage.from(SHOT_BUCKET).upload(path, bytes, { contentType: type, upsert: false });
    if (up.error) throw new Error(up.error.message);
    return path;
  },
  async shot(path) {
    const { data, error } = await admin().storage.from(SHOT_BUCKET).download(path);
    if (error || !data) return null;
    return { bytes: new Uint8Array(await data.arrayBuffer()), type: path.endsWith(".png") ? "image/png" : "image/jpeg" };
  },
};

// ---------- In memory (local demo mode) ----------

interface MemDb {
  updates: UpdateRow[];
  people: Map<string, PersonRow>;
  threads: Map<string, ThreadRow>;
  messages: MessageRow[];
  shots: Map<string, { bytes: Uint8Array; type: string }>;
}
const g = globalThis as unknown as { __dibsInbox?: MemDb };
const mem: MemDb = (g.__dibsInbox ??= { updates: [], people: new Map(), threads: new Map(), messages: [], shots: new Map() });
mem.shots ??= new Map();

const memoryInbox: InboxStore = {
  async person(userId) {
    let p = mem.people.get(userId);
    if (!p) mem.people.set(userId, (p = { user_id: userId, first_seen_at: now(), updates_read_at: null }));
    return { ...p };
  },
  async markUpdatesRead(userId, at) {
    const p = mem.people.get(userId);
    if (p) p.updates_read_at = at;
  },
  async listUpdates() {
    return [...mem.updates].sort((a, b) => b.posted_at.localeCompare(a.posted_at));
  },
  async getUpdate(noteId) {
    return mem.updates.find((u) => u.note_id === noteId) ?? null;
  },
  async postUpdate(u) {
    if (mem.updates.some((x) => x.note_id === u.note_id)) return false;
    mem.updates.push({ ...u, posted_at: now() });
    return true;
  },
  async threadsFor(userId) {
    return [...mem.threads.values()].filter((t) => t.user_id === userId).sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
  },
  async getThread(id) {
    const t = mem.threads.get(id);
    return t ? { ...t } : null;
  },
  async lastMessages(threadIds) {
    const out = new Map<string, MessageRow>();
    for (const m of mem.messages) if (threadIds.includes(m.thread_id)) out.set(m.thread_id, m);
    return out;
  },
  async messages(threadId) {
    return mem.messages.filter((m) => m.thread_id === threadId);
  },
  async createThread({ userId, kind, title }, first) {
    const at = now();
    const thread: ThreadRow = {
      id: randomUUID(),
      user_id: userId,
      kind,
      title,
      status: "received",
      needs_reply: true,
      fixed_in: null,
      tag: null,
      linear_url: null,
      last_message_at: at,
      last_team_at: null,
      last_read_at: null,
      created_at: at,
    };
    mem.threads.set(thread.id, thread);
    const message: MessageRow = { ...first, id: randomUUID(), thread_id: thread.id, photo_paths: first.photo_paths ?? [], created_at: at };
    mem.messages.push(message);
    return { thread: { ...thread }, message };
  },
  async addMessage(threadId, m, patch) {
    const message: MessageRow = { ...m, id: randomUUID(), thread_id: threadId, photo_paths: m.photo_paths ?? [], created_at: now() };
    mem.messages.push(message);
    const t = mem.threads.get(threadId);
    if (t) Object.assign(t, patch, { last_message_at: message.created_at });
    return message;
  },
  async updateThread(id, patch) {
    const t = mem.threads.get(id);
    if (t) Object.assign(t, patch);
  },
  async sentSince(userId, since) {
    return mem.messages.filter((m) => m.user_id === userId && m.from === "person" && m.created_at >= since).length;
  },
  async listAllThreads(f) {
    return [...mem.threads.values()]
      .filter((t) => (!f.needsReply || t.needs_reply) && (!f.kind || t.kind === f.kind) && (!f.status || t.status === f.status))
      .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
      .slice(0, f.limit ?? 100);
  },
  async account() {
    return { email: null, created_at: null };
  },
  async saveShot(userId, bytes, type) {
    const path = `${userId}/${randomUUID()}.${type === "image/png" ? "png" : "jpg"}`;
    mem.shots.set(path, { bytes, type });
    return path;
  },
  async shot(path) {
    return mem.shots.get(path) ?? null;
  },
};

const usingSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const inbox: InboxStore = usingSupabase ? supabaseInbox : memoryInbox;
