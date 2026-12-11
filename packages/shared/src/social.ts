// Instagram posts for @dibby.social, queued in /admin/social and published by the daily cron
// (apps/web/app/api/cron/social). Pure rules only: what a post can hold, when the next slot is.

export const SOCIAL_STATUSES = ["draft", "approved", "publishing", "posted", "failed", "skipped"] as const;
export type SocialStatus = (typeof SOCIAL_STATUSES)[number];
export const SOCIAL_STATUS_LABEL: Record<SocialStatus, string> = {
  draft: "Draft",
  approved: "Approved",
  publishing: "Publishing",
  posted: "Posted",
  failed: "Failed",
  /** A release draft Ee didn't want. Kept so the cron doesn't draft it again. */
  skipped: "Skipped",
};
export const isSocialStatus = (s: unknown): s is SocialStatus => typeof s === "string" && (SOCIAL_STATUSES as readonly string[]).includes(s);

export type SocialMediaType = "image" | "video";
export interface SocialMedia {
  /** Path in the private `social` bucket. */
  path: string;
  type: SocialMediaType;
}

/** One image is a photo post, one video is a Reel, 2–10 of either is a carousel. */
export type SocialKind = "image" | "reel" | "carousel";

export const CAPTION_MAX = 2200;
/** Instagram caps posts and Reels at 5 hashtags (since Dec 2025). */
export const HASHTAG_MAX = 5;
export const MENTION_MAX = 20;
export const CAROUSEL_MAX = 10;
export const ALT_TEXT_MAX = 1000;
/** Supabase Free's per-file cap. Export Reels at 1080p to stay under it. */
export const MEDIA_MAX_BYTES = 50 * 1024 * 1024;
export const MEDIA_TYPES: Record<string, SocialMediaType> = {
  "image/jpeg": "image",
  "video/mp4": "video",
  "video/quicktime": "video",
};

export function kindFor(media: readonly SocialMedia[]): SocialKind | null {
  if (media.length === 1) return media[0]!.type === "video" ? "reel" : "image";
  if (media.length >= 2 && media.length <= CAROUSEL_MAX) return "carousel";
  return null;
}

export const hashtags = (caption: string) => caption.match(/(^|\s)#[\p{L}\p{N}_]+/gu)?.length ?? 0;
export const mentions = (caption: string) => caption.match(/(^|\s)@[\w.]+/g)?.length ?? 0;

/** What would stop Instagram taking it, in words for the admin. Empty when it's fine. */
export function postProblems(post: { caption: string; media: readonly SocialMedia[] }): string[] {
  const out: string[] = [];
  if (!kindFor(post.media)) out.push(post.media.length === 0 ? "Add a photo or a video." : `A carousel takes ${CAROUSEL_MAX} at most.`);
  if (!post.caption.trim()) out.push("Write a caption.");
  if (post.caption.length > CAPTION_MAX) out.push(`The caption's ${post.caption.length - CAPTION_MAX} characters too long.`);
  if (hashtags(post.caption) > HASHTAG_MAX) out.push(`${HASHTAG_MAX} hashtags at most.`);
  if (mentions(post.caption) > MENTION_MAX) out.push(`${MENTION_MAX} @mentions at most.`);
  return out;
}

/** Posting days (Mon, Wed, Fri) and time, Sydney wall clock. */
export const SLOT_DAYS = [1, 3, 5] as const;
export const SLOT_TIME = "18:00";

/**
 * The next free posting slot after `fromLocal` ("2026-12-11T21:30", Sydney wall clock), skipping
 * days that already have a post (`takenDays`, "YYYY-MM-DD"). Returns "YYYY-MM-DDT18:00".
 */
export function nextSlot(fromLocal: string, takenDays: readonly string[] = []): string {
  const taken = new Set(takenDays);
  const [y, m, d] = fromLocal.slice(0, 10).split("-").map(Number) as [number, number, number];
  const day = new Date(Date.UTC(y, m - 1, d));
  for (let i = 0; i < 60; i++, day.setUTCDate(day.getUTCDate() + 1)) {
    const iso = day.toISOString().slice(0, 10);
    const local = `${iso}T${SLOT_TIME}`;
    if (local <= fromLocal) continue;
    if (!(SLOT_DAYS as readonly number[]).includes(day.getUTCDay())) continue;
    if (taken.has(iso)) continue;
    return local;
  }
  throw new Error("No slot in the next 60 days");
}

/** Due: approved and its time has come. */
export const isDue = (p: { status: SocialStatus; scheduled_for: string | null }, now: number) =>
  p.status === "approved" && p.scheduled_for !== null && Date.parse(p.scheduled_for) <= now;
