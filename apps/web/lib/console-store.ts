import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { FeedbackKind, FeedbackStatus } from "@dibs/shared/inbox";

/**
 * Data for the admin console (migration 0035): feature requests and releases. Kept apart from
 * lib/store and lib/inbox, like lib/crews.ts, so console work doesn't touch their files.
 * Supabase with the service key when it's set up, in memory otherwise. Callers check isAdmin(),
 * except listChangelog, which only returns what's published to the public changelog.
 */

export const REQUEST_STATUSES = ["open", "planned", "building", "shipped", "not_doing"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  open: "Open",
  planned: "Planned",
  building: "Building",
  shipped: "Shipped",
  not_doing: "Not doing",
};
export const isRequestStatus = (s: unknown): s is RequestStatus => typeof s === "string" && (REQUEST_STATUSES as readonly string[]).includes(s);

export interface RequestRow {
  id: string;
  title: string;
  notes: string;
  status: RequestStatus;
  linear_key: string | null;
  linear_url: string | null;
  shipped_in: string | null;
  created_at: string;
  updated_at: string;
}
export type RequestPatch = Partial<Pick<RequestRow, "title" | "notes" | "status" | "linear_key" | "linear_url" | "shipped_in">>;

/** A feedback thread as the requests pages need it. */
export interface AskingThread {
  id: string;
  user_id: string;
  kind: FeedbackKind;
  title: string;
  status: FeedbackStatus;
  request_id: string | null;
  last_message_at: string;
}

export interface ReleaseRow {
  id: string;
  subject: string;
  preheader: string;
  date: string;
  markdown: string;
  email: boolean;
  thread: boolean;
  changelog: boolean;
  /** The app version it's about, shown on its card in Updates (0043). */
  app_version?: string | null;
  posted_at: string | null;
  emailed_at: string | null;
  created_at: string;
  updated_at: string;
}
export type ReleaseInput = Pick<ReleaseRow, "id" | "subject" | "preheader" | "date" | "markdown" | "email" | "thread" | "changelog" | "app_version">;
export type ReleasePatch = Partial<Omit<ReleaseRow, "id" | "created_at" | "updated_at">>;

export interface ConsoleStore {
  listRequests(): Promise<RequestRow[]>;
  getRequest(id: string): Promise<RequestRow | null>;
  createRequest(title: string): Promise<RequestRow>;
  updateRequest(id: string, patch: RequestPatch): Promise<void>;
  deleteRequest(id: string): Promise<void>;
  /** How many threads ask for each request, and how many different people. */
  askCounts(): Promise<Map<string, { threads: number; people: number }>>;
  threadsFor(requestId: string): Promise<AskingThread[]>;
  /** Ideas (and anything else) not linked to a request yet, newest first. Closed ones are left out. */
  unlinkedThreads(limit?: number): Promise<AskingThread[]>;
  threadRequest(threadId: string): Promise<string | null>;
  linkThread(threadId: string, requestId: string | null): Promise<void>;

  listReleases(): Promise<ReleaseRow[]>;
  getRelease(id: string): Promise<ReleaseRow | null>;
  /** False if a release with that id already exists. */
  createRelease(r: ReleaseInput): Promise<boolean>;
  updateRelease(id: string, patch: ReleasePatch): Promise<void>;
  deleteRelease(id: string): Promise<void>;
  /** Published releases marked for the changelog: posted in the app or emailed. Newest first. */
  listChangelog(): Promise<ReleaseRow[]>;
  /** Keeps an already-posted update in the app in step when its release is edited (a typo fix). */
  syncPostedUpdate(id: string, title: string, markdown: string, appVersion?: string | null): Promise<void>;
}

const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const now = () => new Date().toISOString();
const THREAD_COLS = "id, user_id, kind, title, status, request_id, last_message_at";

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

const supabaseConsole: ConsoleStore = {
  async listRequests() {
    return must(await admin().from("feature_requests").select("*").order("updated_at", { ascending: false })) as RequestRow[];
  },
  async getRequest(id) {
    if (!isUuid(id)) return null;
    return must(await admin().from("feature_requests").select("*").eq("id", id).maybeSingle()) as RequestRow | null;
  },
  async createRequest(title) {
    return must(await admin().from("feature_requests").insert({ title }).select("*").single()) as RequestRow;
  },
  async updateRequest(id, patch) {
    must(await admin().from("feature_requests").update({ ...patch, updated_at: now() }).eq("id", id));
  },
  async deleteRequest(id) {
    must(await admin().from("feature_requests").delete().eq("id", id));
  },
  async askCounts() {
    const rows = must(await admin().from("feedback_threads").select("request_id, user_id").not("request_id", "is", null)) as { request_id: string; user_id: string }[];
    return countAsks(rows);
  },
  async threadsFor(requestId) {
    return must(await admin().from("feedback_threads").select(THREAD_COLS).eq("request_id", requestId).order("last_message_at", { ascending: false })) as AskingThread[];
  },
  async unlinkedThreads(limit = 50) {
    return must(
      await admin()
        .from("feedback_threads")
        .select(THREAD_COLS)
        .is("request_id", null)
        .neq("kind", "bug")
        .neq("status", "closed")
        .order("last_message_at", { ascending: false })
        .limit(limit),
    ) as AskingThread[];
  },
  async threadRequest(threadId) {
    if (!isUuid(threadId)) return null;
    const row = must(await admin().from("feedback_threads").select("request_id").eq("id", threadId).maybeSingle()) as { request_id: string | null } | null;
    return row?.request_id ?? null;
  },
  async linkThread(threadId, requestId) {
    must(await admin().from("feedback_threads").update({ request_id: requestId }).eq("id", threadId));
    if (requestId) must(await admin().from("feature_requests").update({ updated_at: now() }).eq("id", requestId));
  },

  async listReleases() {
    return must(await admin().from("releases").select("*").order("date", { ascending: false }).order("created_at", { ascending: false })) as ReleaseRow[];
  },
  async getRelease(id) {
    return must(await admin().from("releases").select("*").eq("id", id).maybeSingle()) as ReleaseRow | null;
  },
  async createRelease(r) {
    const rows = must(await admin().from("releases").upsert(r, { onConflict: "id", ignoreDuplicates: true }).select("id")) as unknown[];
    return rows.length > 0;
  },
  async updateRelease(id, patch) {
    must(await admin().from("releases").update({ ...patch, updated_at: now() }).eq("id", id));
  },
  async deleteRelease(id) {
    must(await admin().from("releases").delete().eq("id", id));
  },
  async listChangelog() {
    return must(
      await admin()
        .from("releases")
        .select("*")
        .eq("changelog", true)
        .or("posted_at.not.is.null,emailed_at.not.is.null")
        .order("date", { ascending: false })
        .limit(100),
    ) as ReleaseRow[];
  },
  async syncPostedUpdate(id, title, markdown, appVersion) {
    must(await admin().from("inbox_updates").update({ title, markdown, ...(appVersion === undefined ? {} : { app_version: appVersion }) }).eq("note_id", id));
  },
};

function countAsks(rows: { request_id: string | null; user_id: string }[]) {
  const out = new Map<string, { threads: number; people: number; who: Set<string> }>();
  for (const r of rows) {
    if (!r.request_id) continue;
    const c = out.get(r.request_id) ?? { threads: 0, people: 0, who: new Set<string>() };
    c.threads++;
    c.who.add(r.user_id);
    c.people = c.who.size;
    out.set(r.request_id, c);
  }
  return new Map([...out].map(([k, v]) => [k, { threads: v.threads, people: v.people }]));
}

// ---------- In memory (local demo mode) ----------
// Threads live in lib/inbox's memory store; links to requests are kept here.

interface MemDb {
  requests: Map<string, RequestRow>;
  links: Map<string, string>;
  releases: Map<string, ReleaseRow>;
}
const g = globalThis as unknown as {
  __dibsConsole?: MemDb;
  __dibsInbox?: { threads: Map<string, Omit<AskingThread, "request_id">>; updates: { note_id: string; title: string; markdown: string; app_version?: string | null }[] };
};
const mem: MemDb = (g.__dibsConsole ??= { requests: new Map(), links: new Map(), releases: new Map() });
const memThreads = (): AskingThread[] =>
  [...(g.__dibsInbox?.threads.values() ?? [])].map((t) => ({ ...t, request_id: mem.links.get(t.id) ?? null })).sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
const published = (r: ReleaseRow) => r.changelog && Boolean(r.posted_at || r.emailed_at);
const byDate = (a: ReleaseRow, b: ReleaseRow) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at);

const memoryConsole: ConsoleStore = {
  async listRequests() {
    return [...mem.requests.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  },
  async getRequest(id) {
    const r = mem.requests.get(id);
    return r ? { ...r } : null;
  },
  async createRequest(title) {
    const r: RequestRow = { id: crypto.randomUUID(), title, notes: "", status: "open", linear_key: null, linear_url: null, shipped_in: null, created_at: now(), updated_at: now() };
    mem.requests.set(r.id, r);
    return { ...r };
  },
  async updateRequest(id, patch) {
    const r = mem.requests.get(id);
    if (r) Object.assign(r, patch, { updated_at: now() });
  },
  async deleteRequest(id) {
    mem.requests.delete(id);
    for (const [t, r] of mem.links) if (r === id) mem.links.delete(t);
  },
  async askCounts() {
    return countAsks(memThreads());
  },
  async threadsFor(requestId) {
    return memThreads().filter((t) => t.request_id === requestId);
  },
  async unlinkedThreads(limit = 50) {
    return memThreads()
      .filter((t) => !t.request_id && t.kind !== "bug" && t.status !== "closed")
      .slice(0, limit);
  },
  async threadRequest(threadId) {
    return mem.links.get(threadId) ?? null;
  },
  async linkThread(threadId, requestId) {
    if (requestId) mem.links.set(threadId, requestId);
    else mem.links.delete(threadId);
  },

  async listReleases() {
    return [...mem.releases.values()].sort(byDate);
  },
  async getRelease(id) {
    const r = mem.releases.get(id);
    return r ? { ...r } : null;
  },
  async createRelease(r) {
    if (mem.releases.has(r.id)) return false;
    mem.releases.set(r.id, { ...r, posted_at: null, emailed_at: null, created_at: now(), updated_at: now() });
    return true;
  },
  async updateRelease(id, patch) {
    const r = mem.releases.get(id);
    if (r) Object.assign(r, patch, { updated_at: now() });
  },
  async deleteRelease(id) {
    mem.releases.delete(id);
  },
  async listChangelog() {
    return [...mem.releases.values()].filter(published).sort(byDate);
  },
  async syncPostedUpdate(id, title, markdown, appVersion) {
    const u = g.__dibsInbox?.updates.find((x) => x.note_id === id);
    if (u) Object.assign(u, { title, markdown, ...(appVersion === undefined ? {} : { app_version: appVersion }) });
  },
};

const usingSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const consoleStore: ConsoleStore = usingSupabase ? supabaseConsole : memoryConsole;
