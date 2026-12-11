import "server-only";
import { socialStore, type InstagramToken } from "./social-store";

/**
 * Instagram API with Instagram Login (graph.instagram.com): publishes to @dibby.social, a
 * Business or Creator account. Setup is in docs/instagram.md. The token is long-lived (60 days);
 * the cron refreshes it weekly and keeps it in social_tokens. IG_USER_ID and IG_ACCESS_TOKEN
 * seed that row the first time.
 */

const HOST = "https://graph.instagram.com";
const VERSION = process.env.IG_API_VERSION ?? "v23.0";
const DAY = 86400_000;

export class InstagramError extends Error {}

/** The token in use, seeded from env the first time. Null when Instagram isn't set up. */
export async function instagramToken(): Promise<InstagramToken | null> {
  const saved = await socialStore.token().catch(() => null);
  if (saved) return saved;
  const id = process.env.IG_USER_ID;
  const token = process.env.IG_ACCESS_TOKEN;
  if (!id || !token) return null;
  const seeded: InstagramToken = { ig_user_id: id, access_token: token, expires_at: null, refreshed_at: new Date().toISOString() };
  await socialStore.saveToken(seeded).catch(() => {});
  return seeded;
}

async function call<T>(method: "GET" | "POST", path: string, params: Record<string, string>, token: string): Promise<T> {
  const url = new URL(`${HOST}/${VERSION}/${path}`);
  const body = new URLSearchParams({ ...params, access_token: token });
  const res = await fetch(method === "GET" ? `${url}?${body}` : url, {
    method,
    ...(method === "POST" ? { body, headers: { "content-type": "application/x-www-form-urlencoded" } } : {}),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok || json.error) throw new InstagramError(`Instagram: ${json.error?.message ?? res.status}`);
  return json;
}

/**
 * Swaps the token for a fresh 60-day one. Instagram only allows this once it's a day old; we do
 * it weekly so a missed cron or two never lets it lapse.
 */
export async function refreshTokenIfDue(): Promise<"refreshed" | "fresh" | "not set up"> {
  const t = await instagramToken();
  if (!t) return "not set up";
  if (Date.now() - Date.parse(t.refreshed_at) < 7 * DAY) return "fresh";
  const url = `${HOST}/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: t.access_token })}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: { message?: string } };
  if (!res.ok || !json.access_token) throw new InstagramError(`Couldn't refresh the Instagram token: ${json.error?.message ?? res.status}`);
  await socialStore.saveToken({
    ig_user_id: t.ig_user_id,
    access_token: json.access_token,
    expires_at: json.expires_in ? new Date(Date.now() + json.expires_in * 1000).toISOString() : null,
    refreshed_at: new Date().toISOString(),
  });
  return "refreshed";
}

export interface ContainerInput {
  image_url?: string;
  video_url?: string;
  media_type?: "REELS" | "CAROUSEL" | "VIDEO";
  is_carousel_item?: boolean;
  children?: string[];
  caption?: string;
  alt_text?: string;
}

/** Step one: Instagram fetches the file from our signed URL into a container. */
export async function createContainer(t: InstagramToken, input: ContainerInput): Promise<string> {
  const params: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) continue;
    params[k] = Array.isArray(v) ? v.join(",") : String(v);
  }
  if (input.media_type === "REELS") params.share_to_feed = "true";
  const { id } = await call<{ id: string }>("POST", `${t.ig_user_id}/media`, params, t.access_token);
  return id;
}

export type ContainerStatus = "FINISHED" | "IN_PROGRESS" | "ERROR" | "EXPIRED" | "PUBLISHED";

export async function containerStatus(t: InstagramToken, id: string): Promise<{ code: ContainerStatus; detail: string }> {
  const r = await call<{ status_code: ContainerStatus; status?: string }>("GET", id, { fields: "status_code,status" }, t.access_token);
  return { code: r.status_code, detail: r.status ?? "" };
}

/** Waits until it's ready, or the time's up. Videos take a while to process. */
export async function waitForContainer(t: InstagramToken, id: string, until: number): Promise<ContainerStatus> {
  for (;;) {
    const s = await containerStatus(t, id);
    if (s.code !== "IN_PROGRESS") {
      if (s.code === "ERROR") throw new InstagramError(`Instagram couldn't process it: ${s.detail || "no reason given"}`);
      return s.code;
    }
    if (Date.now() + 4000 > until) return "IN_PROGRESS";
    await new Promise((r) => setTimeout(r, 3000));
  }
}

/** Step two: makes it live. Returns the post's id and link. */
export async function publishContainer(t: InstagramToken, containerId: string): Promise<{ id: string; permalink: string | null }> {
  const { id } = await call<{ id: string }>("POST", `${t.ig_user_id}/media_publish`, { creation_id: containerId }, t.access_token);
  const link = await call<{ permalink?: string }>("GET", id, { fields: "permalink" }, t.access_token).catch(() => ({ permalink: undefined }));
  return { id, permalink: link.permalink ?? null };
}
