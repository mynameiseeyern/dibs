import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SocialMedia, SocialStatus } from "@dibs/shared/social";

/**
 * Instagram posts for @dibby.social (migration 0044). Its own store, Supabase or in memory, like
 * lib/console-store.ts, so it doesn't touch lib/store. Callers check isAdmin() (or CRON_SECRET).
 * Media lives in the private `social` bucket until Instagram has its own copy, then it's deleted.
 */

export const BUCKET = "social";

export interface SocialPost {
  id: string;
  status: SocialStatus;
  caption: string;
  alt_text: string;
  media: SocialMedia[];
  scheduled_for: string | null;
  release_id: string | null;
  ig_container_id: string | null;
  ig_media_id: string | null;
  permalink: string | null;
  error: string | null;
  posted_at: string | null;
  created_at: string;
  updated_at: string;
}
export type SocialPatch = Partial<Omit<SocialPost, "id" | "created_at" | "updated_at">>;
export type NewSocialPost = Pick<SocialPost, "caption"> & Partial<Pick<SocialPost, "alt_text" | "media" | "scheduled_for" | "release_id">>;

export interface InstagramToken {
  ig_user_id: string;
  access_token: string;
  expires_at: string | null;
  refreshed_at: string;
}

export interface SocialStore {
  list(): Promise<SocialPost[]>;
  get(id: string): Promise<SocialPost | null>;
  /** Null if that release already has one. */
  create(p: NewSocialPost): Promise<SocialPost | null>;
  update(id: string, patch: SocialPatch): Promise<void>;
  remove(id: string): Promise<void>;
  releaseIdsWithPosts(): Promise<Set<string>>;

  /** A one-off URL the admin's browser uploads straight to (Vercel can't take 50 MB). */
  uploadTarget(path: string): Promise<{ path: string; token: string }>;
  putFile(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Signed, for previews and for Instagram to fetch. */
  fileUrl(path: string, seconds?: number): Promise<string | null>;
  removeFiles(paths: string[]): Promise<void>;

  token(): Promise<InstagramToken | null>;
  saveToken(t: InstagramToken): Promise<void>;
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

const supabaseSocial: SocialStore = {
  async list() {
    return must(await admin().from("social_posts").select("*").order("scheduled_for", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false })) as SocialPost[];
  },
  async get(id) {
    if (!isUuid(id)) return null;
    return must(await admin().from("social_posts").select("*").eq("id", id).maybeSingle()) as SocialPost | null;
  },
  async create(p) {
    const res = await admin().from("social_posts").insert(p).select("*").single();
    if (res.error?.code === "23505") return null;
    return must(res) as SocialPost;
  },
  async update(id, patch) {
    must(await admin().from("social_posts").update({ ...patch, updated_at: now() }).eq("id", id));
  },
  async remove(id) {
    must(await admin().from("social_posts").delete().eq("id", id));
  },
  async releaseIdsWithPosts() {
    const rows = must(await admin().from("social_posts").select("release_id").not("release_id", "is", null)) as { release_id: string }[];
    return new Set(rows.map((r) => r.release_id));
  },

  async uploadTarget(path) {
    const data = must(await admin().storage.from(BUCKET).createSignedUploadUrl(path));
    return { path: data.path, token: data.token };
  },
  async putFile(path, bytes, contentType) {
    must(await admin().storage.from(BUCKET).upload(path, bytes, { contentType, upsert: true }));
  },
  async fileUrl(path, seconds = 3600) {
    const res = await admin().storage.from(BUCKET).createSignedUrl(path, seconds);
    return res.data?.signedUrl ?? null;
  },
  async removeFiles(paths) {
    if (paths.length) must(await admin().storage.from(BUCKET).remove(paths));
  },

  async token() {
    return must(await admin().from("social_tokens").select("ig_user_id, access_token, expires_at, refreshed_at").eq("id", "instagram").maybeSingle()) as InstagramToken | null;
  },
  async saveToken(t) {
    must(await admin().from("social_tokens").upsert({ id: "instagram", ...t }, { onConflict: "id" }));
  },
};

// ---------- In memory (local demo mode) ----------
// Enough to click through /admin/social. Uploads and publishing need Supabase and Instagram.

interface MemDb {
  posts: Map<string, SocialPost>;
  files: Map<string, { bytes: Uint8Array; type: string }>;
  token: InstagramToken | null;
}
const g = globalThis as unknown as { __dibsSocial?: MemDb };
const mem: MemDb = (g.__dibsSocial ??= { posts: new Map(), files: new Map(), token: null });

const memorySocial: SocialStore = {
  async list() {
    return [...mem.posts.values()].sort((a, b) => (a.scheduled_for ?? "9").localeCompare(b.scheduled_for ?? "9") || b.created_at.localeCompare(a.created_at));
  },
  async get(id) {
    const p = mem.posts.get(id);
    return p ? { ...p, media: [...p.media] } : null;
  },
  async create(p) {
    if (p.release_id && [...mem.posts.values()].some((x) => x.release_id === p.release_id)) return null;
    const row: SocialPost = {
      id: crypto.randomUUID(),
      status: "draft",
      caption: p.caption,
      alt_text: p.alt_text ?? "",
      media: p.media ?? [],
      scheduled_for: p.scheduled_for ?? null,
      release_id: p.release_id ?? null,
      ig_container_id: null,
      ig_media_id: null,
      permalink: null,
      error: null,
      posted_at: null,
      created_at: now(),
      updated_at: now(),
    };
    mem.posts.set(row.id, row);
    return { ...row };
  },
  async update(id, patch) {
    const p = mem.posts.get(id);
    if (p) Object.assign(p, patch, { updated_at: now() });
  },
  async remove(id) {
    mem.posts.delete(id);
  },
  async releaseIdsWithPosts() {
    return new Set([...mem.posts.values()].map((p) => p.release_id).filter((x): x is string => Boolean(x)));
  },

  async uploadTarget() {
    throw new Error("Uploads need Supabase set up.");
  },
  async putFile(path, bytes, contentType) {
    mem.files.set(path, { bytes, type: contentType });
  },
  async fileUrl(path) {
    const f = mem.files.get(path);
    return f ? `data:${f.type};base64,${Buffer.from(f.bytes).toString("base64")}` : null;
  },
  async removeFiles(paths) {
    for (const p of paths) mem.files.delete(p);
  },

  async token() {
    return mem.token;
  },
  async saveToken(t) {
    mem.token = t;
  },
};

export const usingSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const socialStore: SocialStore = usingSupabase ? supabaseSocial : memorySocial;
