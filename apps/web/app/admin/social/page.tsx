import Link from "next/link";
import { notFound } from "next/navigation";
import * as Button from "@/components/ui/button";
import { isAdmin } from "@/lib/admin-access";
import { instagramToken } from "@/lib/instagram";
import { socialStore, type SocialPost } from "@/lib/social-store";
import { formatStamp } from "@/lib/time";
import { createPost } from "./actions";
import { SocialPills } from "./SocialPills";

export const metadata = { title: "Instagram" };
export const dynamic = "force-dynamic";

function Rows({ posts, empty, when }: { posts: SocialPost[]; empty: string; when: (p: SocialPost) => string }) {
  if (posts.length === 0) return <p className="paragraph-sm muted">{empty}</p>;
  return (
    <div className="admin-list">
      {posts.map((p) => (
        <Link key={p.id} href={`/admin/social/${p.id}`} className="admin-row">
          <span className="admin-row__main">
            <span className="admin-row__title label-md">{p.caption.split("\n")[0] || "No caption yet"}</span>
            <span className="paragraph-xs muted">{when(p)}</span>
          </span>
          <span className="admin-row__end">
            <SocialPills p={p} />
          </span>
        </Link>
      ))}
    </div>
  );
}

/** @dibby.social: write posts, approve them, and the daily cron posts them at their time. */
export default async function Social() {
  if (!(await isAdmin())) notFound();
  const [posts, token] = await Promise.all([socialStore.list().catch(() => null), instagramToken().catch(() => null)]);
  const all = posts ?? [];
  const at = (p: SocialPost) => (p.scheduled_for ? formatStamp(p.scheduled_for) : "No time yet");
  const queued = all.filter((p) => p.status === "approved" || p.status === "publishing");
  const drafts = all.filter((p) => p.status === "draft" || p.status === "failed");
  const posted = all.filter((p) => p.status === "posted").sort((a, b) => (b.posted_at ?? "").localeCompare(a.posted_at ?? ""));

  return (
    <main className="page">
      <header className="admin-head">
        <div>
          <h1 className="title-h3">Instagram</h1>
          <p className="paragraph-sm muted">
            Posts for{" "}
            <a href="https://www.instagram.com/dibby.social/" target="_blank" rel="noreferrer" className="label-sm">
              @dibby.social
            </a>
            . Nothing goes out until it&rsquo;s approved. Approved posts go at their time, checked once a day around 7pm. New releases get a draft made for them.
          </p>
        </div>
        <span className={token ? "admin-pill admin-pill--on" : "admin-pill admin-alert"}>{token ? "Instagram connected" : "Instagram not connected"}</span>
      </header>

      {posts === null && <p className="paragraph-sm muted">Couldn&rsquo;t read posts. Has migration 0044 been run?</p>}

      <div className="admin-cols">
        <div className="flex flex-col gap-6">
          <section className="admin-card" aria-labelledby="q-h">
            <h2 id="q-h" className="label-lg">Going out</h2>
            <Rows posts={queued} empty="Nothing approved yet." when={at} />
          </section>
          <section className="admin-card" aria-labelledby="d-h">
            <h2 id="d-h" className="label-lg">Drafts</h2>
            <Rows posts={drafts} empty="No drafts. Start one on the right." when={(p) => (p.status === "failed" ? `Failed: ${p.error ?? "unknown"}` : at(p))} />
          </section>
          <section className="admin-card" aria-labelledby="p-h">
            <h2 id="p-h" className="label-lg">Posted</h2>
            <Rows posts={posted} empty="Nothing posted from here yet." when={(p) => (p.posted_at ? formatStamp(p.posted_at) : "")} />
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section className="admin-card" aria-labelledby="new-h">
            <h2 id="new-h" className="label-lg">New post</h2>
            <form action={createPost} className="admin-form">
              <label className="admin-field">
                <span className="label-sm">Caption</span>
                <textarea name="caption" className="admin-textarea admin-textarea--short" placeholder={"group chat: “we should catch up soon”…"} maxLength={2200} />
              </label>
              <p className="paragraph-xs muted">It gets the next free Mon, Wed or Fri at 6pm. Add the photos or video on the next screen.</p>
              <div>
                <Button.Root type="submit" variant="primary" size="small">
                  Start draft
                </Button.Root>
              </div>
            </form>
          </section>
          {!token && (
            <section className="admin-card" aria-labelledby="set-h">
              <h2 id="set-h" className="label-lg">Connect Instagram</h2>
              <p className="paragraph-sm muted">
                Set <code className="code">IG_USER_ID</code> and <code className="code">IG_ACCESS_TOKEN</code> on Vercel. The steps are in <code className="code">docs/instagram.md</code>. You can write and approve drafts before then.
              </p>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
