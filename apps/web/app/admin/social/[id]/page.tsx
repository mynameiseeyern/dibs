import Link from "next/link";
import { notFound } from "next/navigation";
import { CAPTION_MAX, hashtags, HASHTAG_MAX, kindFor, postProblems } from "@dibs/shared/social";
import { sydneyDate, sydneyTime } from "@dibs/shared/when";
import * as Button from "@/components/ui/button";
import { isAdmin } from "@/lib/admin-access";
import { socialStore } from "@/lib/social-store";
import { formatStamp } from "@/lib/time";
import { approvePost, deletePost, moveMedia, postNow, removeMedia, savePost, unapprovePost } from "../actions";
import { MediaUpload } from "../MediaUpload";
import { SocialPills } from "../SocialPills";

export const metadata = { title: "Instagram post" };
export const dynamic = "force-dynamic";
// Post now waits for Instagram to process a video, up to most of a minute.
export const maxDuration = 60;

const local = (iso: string | null) => (iso ? `${sydneyDate(new Date(iso))}T${sydneyTime(new Date(iso))}` : "");

/** One post: its media, caption and time, then approve it (or post it now). */
export default async function SocialPost({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  if (!(await isAdmin())) notFound();
  const { id } = await params;
  const sp = await searchParams;
  const p = await socialStore.get(id);
  if (!p) notFound();
  const locked = p.status === "posted" || p.status === "publishing";
  const media = await Promise.all(p.media.map(async (m) => ({ ...m, url: locked && p.status === "posted" ? null : await socialStore.fileUrl(m.path, 3600).catch(() => null) })));
  const problems = postProblems(p);
  const kind = kindFor(p.media);

  return (
    <main className="page">
      <Link href="/admin/social" className="label-sm">
        ← Instagram
      </Link>
      <header className="admin-head">
        <div>
          <h1 className="title-h3">{kind === "reel" ? "Reel" : kind === "carousel" ? "Carousel" : "Post"}</h1>
          <p className="paragraph-sm muted">
            {p.scheduled_for && !p.posted_at ? `Goes out ${formatStamp(p.scheduled_for)}` : ""}
            {p.posted_at ? `Posted ${formatStamp(p.posted_at)}` : ""}
            {p.release_id ? (
              <>
                {" · from "}
                <Link href={`/admin/releases/${p.release_id}`} className="label-sm">
                  a release
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <div className="admin-form__row">
          <SocialPills p={p} />
        </div>
      </header>

      {sp.ok && (
        <p className="paragraph-sm admin-pill admin-pill--on" role="status" style={{ alignSelf: "flex-start", whiteSpace: "normal" }}>
          {sp.ok}
        </p>
      )}
      {(sp.error || (p.status === "failed" && p.error)) && (
        <p className="paragraph-sm admin-pill admin-pill--warn" role="alert" style={{ alignSelf: "flex-start", whiteSpace: "normal" }}>
          {sp.error ?? p.error}
        </p>
      )}

      <div className="admin-cols">
        <div className="flex flex-col gap-6">
          <section className="admin-card" aria-labelledby="m-h">
            <h2 id="m-h" className="label-lg">Photos and videos</h2>
            {p.status === "posted" ? (
              <p className="paragraph-sm muted">
                The files were cleared out once Instagram had them.{" "}
                {p.permalink && (
                  <a href={p.permalink} target="_blank" rel="noreferrer" className="label-sm">
                    See it on Instagram ↗
                  </a>
                )}
              </p>
            ) : (
              <>
                {media.length > 0 && (
                  <div className="admin-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))" }}>
                    {media.map((m, i) => (
                      <figure key={m.path} className="flex flex-col gap-2">
                        {m.url ? (
                          m.type === "video" ? (
                            <video src={m.url} controls muted playsInline style={{ width: "100%", aspectRatio: "4 / 5", objectFit: "cover", borderRadius: 12, background: "var(--bg-soft-200)" }} />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={m.url} alt="" style={{ width: "100%", aspectRatio: "4 / 5", objectFit: "cover", borderRadius: 12, background: "var(--bg-soft-200)" }} />
                          )
                        ) : (
                          <div className="paragraph-xs muted" style={{ aspectRatio: "4 / 5", borderRadius: 12, background: "var(--bg-soft-200)", display: "grid", placeItems: "center" }}>
                            Can&rsquo;t preview
                          </div>
                        )}
                        {!locked && (
                          <div className="admin-form__row" style={{ gap: 4 }}>
                            {media.length > 1 && (
                              <>
                                <form action={moveMedia.bind(null, p.id, m.path, -1)}>
                                  <Button.Root type="submit" variant="neutral" mode="ghost" size="small" disabled={i === 0} aria-label="Move earlier">
                                    <Button.Icon as="i" className="ri-arrow-left-line" />
                                  </Button.Root>
                                </form>
                                <form action={moveMedia.bind(null, p.id, m.path, 1)}>
                                  <Button.Root type="submit" variant="neutral" mode="ghost" size="small" disabled={i === media.length - 1} aria-label="Move later">
                                    <Button.Icon as="i" className="ri-arrow-right-line" />
                                  </Button.Root>
                                </form>
                              </>
                            )}
                            <form action={removeMedia.bind(null, p.id, m.path)}>
                              <Button.Root type="submit" variant="error" mode="ghost" size="small">
                                Remove
                              </Button.Root>
                            </form>
                          </div>
                        )}
                      </figure>
                    ))}
                  </div>
                )}
                {!locked && <MediaUpload postId={p.id} />}
              </>
            )}
          </section>

          <section className="admin-card" aria-labelledby="c-h">
            <h2 id="c-h" className="label-lg">Caption</h2>
            <form action={savePost.bind(null, p.id)} className="admin-form">
              <label className="admin-field">
                <span className="label-sm">
                  Caption · {p.caption.length}/{CAPTION_MAX} · {hashtags(p.caption)}/{HASHTAG_MAX} hashtags
                </span>
                <textarea name="caption" className="admin-textarea" style={{ fontFamily: "var(--font-sans)", minHeight: 240 }} defaultValue={p.caption} maxLength={CAPTION_MAX} disabled={locked} />
              </label>
              <label className="admin-field">
                <span className="label-sm">Alt text, for people using a screen reader (photos only)</span>
                <textarea name="alt_text" className="admin-textarea admin-textarea--short" defaultValue={p.alt_text} maxLength={1000} disabled={locked} />
              </label>
              <label className="admin-field">
                <span className="label-sm">Goes out (Sydney time)</span>
                <input name="scheduled_for" type="datetime-local" className="admin-input" defaultValue={local(p.scheduled_for)} style={{ maxWidth: 240 }} disabled={locked} />
              </label>
              <p className="paragraph-xs muted">Sounds like a mate in the group chat. 5 hashtags at most. Saving an approved post sends it back to a draft.</p>
              {!locked && (
                <div>
                  <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
                    Save
                  </Button.Root>
                </div>
              )}
            </form>
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section className="admin-card" aria-labelledby="go-h">
            <h2 id="go-h" className="label-lg">Send it out</h2>
            {p.status === "posted" ? (
              <p className="paragraph-sm muted">It&rsquo;s live.</p>
            ) : (
              <>
                {problems.length > 0 && (
                  <ul className="paragraph-xs admin-alert" style={{ paddingLeft: 16, listStyle: "disc" }}>
                    {problems.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                )}
                {p.status === "approved" ? (
                  <form action={unapprovePost.bind(null, p.id)} className="admin-form">
                    <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
                      Unapprove
                    </Button.Root>
                    <span className="paragraph-xs muted">Approved. It goes out {p.scheduled_for ? formatStamp(p.scheduled_for) : "at the next slot"}.</span>
                  </form>
                ) : (
                  !locked && (
                    <form action={approvePost.bind(null, p.id)} className="admin-form">
                      <Button.Root type="submit" variant="primary" size="small" disabled={problems.length > 0}>
                        Approve
                      </Button.Root>
                      <span className="paragraph-xs muted">Save first: this approves what&rsquo;s saved. A time that&rsquo;s passed moves to the next free slot.</span>
                    </form>
                  )
                )}
                <form action={postNow.bind(null, p.id)} className="admin-form">
                  <Button.Root type="submit" variant="neutral" mode="stroke" size="small" disabled={problems.length > 0}>
                    {p.status === "publishing" ? "Check on it" : "Post now"}
                  </Button.Root>
                  <span className="paragraph-xs muted">Straight to Instagram, skipping the queue. Videos can take a minute to process.</span>
                </form>
              </>
            )}
          </section>

          {p.status !== "publishing" && (
            <form action={deletePost.bind(null, p.id)}>
              <Button.Root type="submit" variant="error" mode="ghost" size="small">
                {p.status === "posted" ? "Forget it here (stays on Instagram)" : p.release_id ? "Skip this one" : "Delete draft"}
              </Button.Root>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
