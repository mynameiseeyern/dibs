"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ALT_TEXT_MAX, CAPTION_MAX, CAROUSEL_MAX, MEDIA_MAX_BYTES, MEDIA_TYPES, postProblems } from "@dibs/shared/social";
import { isAdmin } from "@/lib/admin-access";
import { nextFreeSlot, publishPost, SocialError } from "@/lib/social";
import { socialStore } from "@/lib/social-store";
import { localToIso } from "@/lib/time";

async function gate() {
  if (!(await isAdmin())) throw new Error("Not allowed");
}

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

function refresh(id?: string) {
  revalidatePath("/admin/social");
  if (id) revalidatePath(`/admin/social/${id}`);
}

function back(id: string, msg: string, kind: "ok" | "error" = "ok"): never {
  redirect(`/admin/social/${id}?${kind}=${encodeURIComponent(msg)}`);
}

export async function createPost(form: FormData): Promise<void> {
  await gate();
  const post = await socialStore.create({ caption: text(form.get("caption"), CAPTION_MAX), scheduled_for: await nextFreeSlot() });
  if (!post) return;
  refresh(post.id);
  redirect(`/admin/social/${post.id}`);
}

/** Posted ones are on Instagram already, so only the record can change (and it can't). */
async function editable(id: string) {
  const p = await socialStore.get(id);
  if (!p) redirect("/admin/social");
  if (p.status === "posted" || p.status === "publishing") back(id, "It's already going out, so it can't change here.", "error");
  return p;
}

export async function savePost(id: string, form: FormData): Promise<void> {
  await gate();
  const p = await editable(id);
  const when = localToIso(text(form.get("scheduled_for"), 16));
  // Editing an approved post sends it back to draft, so nothing changes under an approval.
  await socialStore.update(id, {
    caption: text(form.get("caption"), CAPTION_MAX),
    alt_text: text(form.get("alt_text"), ALT_TEXT_MAX),
    scheduled_for: when ?? p.scheduled_for,
    status: "draft",
    error: null,
  });
  refresh(id);
  back(id, p.status === "approved" ? "Saved. It's back to a draft: approve it again when it's right." : "Saved.");
}

/** For the uploader: a one-off URL to put the file straight into the bucket. */
export async function mediaUploadTarget(id: string, name: string, type: string, size: number): Promise<{ path: string; token: string } | { error: string }> {
  await gate();
  const p = await socialStore.get(id);
  if (!p || p.status === "posted" || p.status === "publishing") return { error: "This post can't change now." };
  if (!MEDIA_TYPES[type]) return { error: "JPEG photos or MP4/MOV videos only. Export PNGs as JPEG first." };
  if (size > MEDIA_MAX_BYTES) return { error: "Over 50 MB. Export it at 1080p." };
  if (p.media.length >= CAROUSEL_MAX) return { error: `${CAROUSEL_MAX} files at most.` };
  const ext = type === "image/jpeg" ? "jpg" : type === "video/quicktime" ? "mov" : "mp4";
  const safe = name.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "file";
  try {
    return await socialStore.uploadTarget(`posts/${id}/${Date.now()}-${safe}.${ext}`);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't start the upload." };
  }
}

export async function attachMedia(id: string, path: string, type: string): Promise<void> {
  await gate();
  const p = await socialStore.get(id);
  const kind = MEDIA_TYPES[type];
  if (!p || !kind || !path.startsWith(`posts/${id}/`) || p.media.some((m) => m.path === path)) return;
  await socialStore.update(id, { media: [...p.media, { path, type: kind }], status: "draft" });
  refresh(id);
}

export async function removeMedia(id: string, path: string): Promise<void> {
  await gate();
  const p = await editable(id);
  await socialStore.update(id, { media: p.media.filter((m) => m.path !== path), status: "draft" });
  await socialStore.removeFiles([path]).catch(() => {});
  refresh(id);
}

export async function moveMedia(id: string, path: string, by: -1 | 1): Promise<void> {
  await gate();
  const p = await editable(id);
  const i = p.media.findIndex((m) => m.path === path);
  const j = i + by;
  if (i < 0 || j < 0 || j >= p.media.length) return;
  const media = [...p.media];
  [media[i], media[j]] = [media[j]!, media[i]!];
  await socialStore.update(id, { media, status: "draft" });
  refresh(id);
}

export async function approvePost(id: string): Promise<void> {
  await gate();
  const p = await editable(id);
  const problems = postProblems(p);
  if (problems.length) back(id, problems.join(" "), "error");
  const when = p.scheduled_for && Date.parse(p.scheduled_for) > Date.now() ? p.scheduled_for : await nextFreeSlot();
  await socialStore.update(id, { status: "approved", scheduled_for: when, error: null });
  refresh(id);
  back(id, "Approved. It goes out at its time.");
}

export async function unapprovePost(id: string): Promise<void> {
  await gate();
  await editable(id);
  await socialStore.update(id, { status: "draft" });
  refresh(id);
  back(id, "Back to a draft. It won't go out.");
}

export async function postNow(id: string): Promise<void> {
  await gate();
  const p = await socialStore.get(id);
  if (!p) redirect("/admin/social");
  if (p.status === "draft" || p.status === "failed") {
    const problems = postProblems(p);
    if (problems.length) back(id, problems.join(" "), "error");
    await socialStore.update(id, { status: "approved" });
  }
  let res: Awaited<ReturnType<typeof publishPost>>;
  try {
    res = await publishPost(id);
  } catch (e) {
    refresh(id);
    back(id, e instanceof SocialError || (e instanceof Error && e.message.startsWith("Instagram")) ? e.message : "Couldn't post it.", "error");
  }
  refresh(id);
  back(id, res === "posted" ? "Posted to Instagram." : "Instagram's still processing the video. Press Post now again in a minute, or the cron finishes it.");
}

export async function deletePost(id: string): Promise<void> {
  await gate();
  const p = await socialStore.get(id);
  if (!p) redirect("/admin/social");
  if (p.status === "publishing") back(id, "It's going out right now. Try again in a minute.", "error");
  await socialStore.removeFiles(p.media.map((m) => m.path)).catch(() => {});
  // A release's draft stays as skipped, or the cron would make it again. Deleting a posted one
  // only forgets it here: it stays on Instagram.
  if (p.release_id && p.status !== "posted") await socialStore.update(id, { status: "skipped", media: [], scheduled_for: null });
  else await socialStore.remove(id);
  refresh();
  redirect("/admin/social");
}
