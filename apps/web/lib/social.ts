import "server-only";
import { CAPTION_MAX, HASHTAG_MAX, isDue, kindFor, nextSlot, postProblems, type SocialMedia } from "@dibs/shared/social";
import { sydneyDate, sydneyTime } from "@dibs/shared/when";
import { consoleStore, type ReleaseRow } from "./console-store";
import { createContainer, instagramToken, InstagramError, publishContainer, refreshTokenIfDue, waitForContainer } from "./instagram";
import { releaseCard } from "./social-card";
import { socialStore, type SocialPost } from "./social-store";
import { localToIso } from "./time";

/**
 * Instagram for @dibby.social. Nothing posts without Ee's say-so: drafts (written here or made
 * from a release) only go out once they're approved in /admin/social, and then at their time.
 * The daily cron (app/api/cron/social) drafts new releases, refreshes the token and posts
 * what's due. Files are deleted from the bucket as soon as Instagram has its own copy.
 */

export class SocialError extends Error {}

const DAY = 86400_000;
const nowLocal = () => `${sydneyDate(new Date())}T${sydneyTime(new Date())}`;

/** The next Mon/Wed/Fri 6pm (Sydney) that doesn't have a post yet. */
export async function nextFreeSlot(): Promise<string> {
  const posts = await socialStore.list();
  const taken = posts.filter((p) => p.scheduled_for && p.status !== "failed" && p.status !== "skipped").map((p) => sydneyDate(new Date(p.scheduled_for!)));
  return localToIso(nextSlot(nowLocal(), taken))!;
}

// ---------- Drafts from releases ----------

const MODEL = process.env.DIBBY_MODEL ?? "claude-haiku-5-5";

const CAPTION_RULES = `You write Instagram captions for Dibby, a free group plans app for uni students and young people in Australia (make a plan, drop the link in the group chat, everyone votes on where and when, split the bill after).
Write one caption announcing the release you're given.
- Sound like a mate in the group chat: Gen Z, Australian spelling, lowercase is fine, never corporate or millennial.
- Open with a relatable hook about group chats or making plans, then say what's new in one or two short lines.
- Only mention features that are in the release. Never invent features, numbers or dates.
- Never pushy about money.
- End with "free on iPhone, link in bio 📲" on its own line, then 3 to ${HASHTAG_MAX} hashtags on the last line, always including #dibby.
- Under 600 characters. Plain text only, no markdown.`;

/** Haiku writes it; if that's not available, a plain one from the release itself. */
async function releaseCaption(r: ReleaseRow): Promise<string> {
  const fallback = `${r.subject.toLowerCase()} 👀\n\n${r.preheader}\n\nfree on iPhone, link in bio 📲\n\n#dibby #groupchat #plans`;
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return fallback;
  try {
    const res = await fetch(`${process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com"}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 500,
        system: CAPTION_RULES,
        messages: [{ role: "user", content: `Release: ${r.subject}\n${r.preheader}\n\n${r.markdown.slice(0, 6000)}` }],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return fallback;
    const json = (await res.json()) as { content: { type: string; text?: string }[] };
    const text = json.content.find((b) => b.type === "text")?.text?.trim();
    if (!text) return fallback;
    const caption = text.slice(0, CAPTION_MAX);
    return postProblems({ caption, media: [{ path: "x", type: "image" }] }).length ? fallback : caption;
  } catch {
    return fallback;
  }
}

/** Released, on the changelog, and out in the last few days (older ones aren't news any more). */
const wantsPost = (r: ReleaseRow, now: number) => {
  const out = r.posted_at ?? r.emailed_at;
  return r.changelog && Boolean(out) && now - Date.parse(out!) < 3 * DAY;
};

/** A draft post for one release: its own card and caption, at the next free slot. Not approved. */
export async function draftFromRelease(r: ReleaseRow): Promise<SocialPost | null> {
  const card = await releaseCard({ title: r.subject, line: r.preheader, version: r.app_version ?? null });
  const path = `releases/${r.id}.jpg`;
  await socialStore.putFile(path, card, "image/jpeg");
  const post = await socialStore.create({
    caption: await releaseCaption(r),
    alt_text: `A violet card from Dibby that says "New in the app: ${r.subject}". ${r.preheader}`.slice(0, 1000),
    media: [{ path, type: "image" }],
    scheduled_for: await nextFreeSlot(),
    release_id: r.id,
  });
  if (!post) await socialStore.removeFiles([path]).catch(() => {});
  return post;
}

export async function draftNewReleases(): Promise<string[]> {
  const [releases, done] = await Promise.all([consoleStore.listReleases(), socialStore.releaseIdsWithPosts()]);
  const now = Date.now();
  const made: string[] = [];
  for (const r of releases) {
    if (done.has(r.id) || !wantsPost(r, now)) continue;
    if (await draftFromRelease(r)) made.push(r.id);
  }
  return made;
}

// ---------- Publishing ----------

async function urlFor(m: SocialMedia): Promise<string> {
  const url = await socialStore.fileUrl(m.path, 3600);
  if (!url || url.startsWith("data:")) throw new SocialError("Couldn't make a link Instagram can fetch. Is Supabase set up?");
  return url;
}

/** Builds Instagram's container for the post (children first for a carousel). */
async function buildContainer(p: SocialPost, until: number): Promise<string> {
  const t = (await instagramToken())!;
  const kind = kindFor(p.media);
  if (kind === "image") return createContainer(t, { image_url: await urlFor(p.media[0]!), caption: p.caption, ...(p.alt_text ? { alt_text: p.alt_text } : {}) });
  if (kind === "reel") return createContainer(t, { video_url: await urlFor(p.media[0]!), media_type: "REELS", caption: p.caption });
  const children: string[] = [];
  for (const m of p.media) {
    const id = await createContainer(t, m.type === "video" ? { video_url: await urlFor(m), media_type: "VIDEO", is_carousel_item: true } : { image_url: await urlFor(m), is_carousel_item: true });
    if ((await waitForContainer(t, id, until)) !== "FINISHED") throw new SocialError("A video in the carousel is still processing. Try again in a few minutes.");
    children.push(id);
  }
  return createContainer(t, { media_type: "CAROUSEL", children, caption: p.caption });
}

export type PublishResult = "posted" | "processing";

/**
 * Posts an approved post now. Safe to repeat: a Reel that's still processing keeps its container
 * and the next go picks it up. On success the files are deleted from the bucket.
 */
export async function publishPost(id: string, budgetMs = 50_000): Promise<PublishResult> {
  const until = Date.now() + budgetMs;
  const p = await socialStore.get(id);
  if (!p) throw new SocialError("That post's gone.");
  if (p.status === "posted") return "posted";
  if (p.status !== "approved" && p.status !== "publishing") throw new SocialError("Approve it first.");
  const problems = postProblems(p);
  if (problems.length) throw new SocialError(problems.join(" "));
  const t = await instagramToken();
  if (!t) throw new SocialError("Instagram isn't connected yet. See docs/instagram.md.");

  await socialStore.update(id, { status: "publishing", error: null });
  try {
    let container = p.ig_container_id;
    let state = container ? await waitForContainer(t, container, until) : null;
    // Containers expire after a day; make a fresh one if it has.
    if (!container || state === "EXPIRED") {
      container = await buildContainer(p, until);
      await socialStore.update(id, { ig_container_id: container });
      state = await waitForContainer(t, container, until);
    }
    if (state === "IN_PROGRESS") return "processing";
    const live = await publishContainer(t, container);
    await socialStore.update(id, { status: "posted", ig_media_id: live.id, permalink: live.permalink, posted_at: new Date().toISOString(), error: null });
    await socialStore.removeFiles(p.media.map((m) => m.path)).catch(() => {});
    return "posted";
  } catch (e) {
    const msg = e instanceof InstagramError || e instanceof SocialError ? e.message : "Something went wrong posting it.";
    await socialStore.update(id, { status: "failed", error: msg, ig_container_id: null });
    throw e instanceof SocialError || e instanceof InstagramError ? e : new SocialError(msg);
  }
}

// ---------- The daily run ----------

export interface SocialRun {
  token: string;
  drafted: string[];
  posted: string[];
  processing: string[];
  failed: string[];
}

/** Once a day at 6pm Sydney (Vercel Hobby runs it within the hour). */
export async function runSocial(): Promise<SocialRun> {
  const out: SocialRun = { token: "", drafted: [], posted: [], processing: [], failed: [] };
  const until = Date.now() + 50_000;
  out.token = await refreshTokenIfDue().catch((e) => `failed: ${e instanceof Error ? e.message : e}`);
  out.drafted = await draftNewReleases().catch((e) => {
    console.error("[social] drafts", e);
    return [];
  });
  const now = Date.now();
  const due = (await socialStore.list()).filter((p) => isDue(p, now) || p.status === "publishing");
  for (const p of due) {
    const left = until - Date.now();
    if (left < 8000) break;
    try {
      const r = await publishPost(p.id, left - 2000);
      (r === "posted" ? out.posted : out.processing).push(p.id);
    } catch (e) {
      console.error("[social] publish", p.id, e);
      out.failed.push(p.id);
    }
  }
  return out;
}
