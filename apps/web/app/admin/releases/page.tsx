import Link from "next/link";
import { notFound } from "next/navigation";
import * as Button from "@/components/ui/button";
import { isAdmin } from "@/lib/admin-access";
import { consoleStore } from "@/lib/console-store";
import { formatStamp } from "@/lib/time";
import { createRelease } from "./actions";
import { ReleasePills } from "./ReleasePills";

export const metadata = { title: "Releases" };
export const dynamic = "force-dynamic";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });

/** Building in public: release notes written here, then posted in the app, emailed, and shown on /changelog. */
export default async function Releases() {
  if (!(await isAdmin())) notFound();
  const releases = await consoleStore.listReleases().catch(() => null);
  const drafts = (releases ?? []).filter((r) => !r.posted_at && !r.emailed_at);
  const out = (releases ?? []).filter((r) => r.posted_at || r.emailed_at);

  return (
    <main className="page">
      <header className="admin-head">
        <div>
          <h1 className="title-h3">Releases</h1>
          <p className="paragraph-sm muted">
            Write it once: post it to Updates in the app, email the beta list, and it shows on the{" "}
            <a href="/changelog" target="_blank" rel="noreferrer" className="label-sm">
              changelog
            </a>
            .
          </p>
        </div>
      </header>

      <div className="admin-cols">
        <div className="flex flex-col gap-6">
          {releases === null ? (
            <p className="paragraph-sm muted">Couldn&rsquo;t read releases. Has migration 0035 been run?</p>
          ) : (
            <>
              <section className="admin-card" aria-labelledby="dr-h">
                <h2 id="dr-h" className="label-lg">Drafts</h2>
                {drafts.length === 0 ? (
                  <p className="paragraph-sm muted">No drafts. Start one on the right.</p>
                ) : (
                  <div className="admin-list">
                    {drafts.map((r) => (
                      <Link key={r.id} href={`/admin/releases/${r.id}`} className="admin-row">
                        <span className="admin-row__main">
                          <span className="admin-row__title label-md">{r.subject}</span>
                          <span className="paragraph-xs muted">
                            {r.date} · edited {formatStamp(r.updated_at)}
                          </span>
                        </span>
                        <span className="admin-row__end">
                          <ReleasePills r={r} />
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
              <section className="admin-card" aria-labelledby="out-h">
                <h2 id="out-h" className="label-lg">Out</h2>
                {out.length === 0 ? (
                  <p className="paragraph-sm muted">Nothing out from here yet. Notes sent with pnpm release-notes don&rsquo;t show here: paste one in to bring it across.</p>
                ) : (
                  <div className="admin-list">
                    {out.map((r) => (
                      <Link key={r.id} href={`/admin/releases/${r.id}`} className="admin-row">
                        <span className="admin-row__main">
                          <span className="admin-row__title label-md">{r.subject}</span>
                          <span className="paragraph-xs muted">{r.date}</span>
                        </span>
                        <span className="admin-row__end">
                          <ReleasePills r={r} />
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        <section className="admin-card" aria-labelledby="new-h">
          <h2 id="new-h" className="label-lg">New release</h2>
          <form action={createRelease} className="admin-form">
            <label className="admin-field">
              <span className="label-sm">Subject</span>
              <input name="subject" className="admin-input" placeholder="Crews are here" maxLength={120} />
            </label>
            <label className="admin-field">
              <span className="label-sm">Date</span>
              <input name="date" type="date" className="admin-input" defaultValue={today()} />
            </label>
            <label className="admin-field">
              <span className="label-sm">Or paste a whole note file</span>
              <textarea name="markdown" className="admin-textarea admin-textarea--short" placeholder={"---\nsubject: …\npreheader: …\ndate: 2026-12-12\n---\n\nWhat's new…"} />
            </label>
            <input type="hidden" name="email" value="on" />
            <input type="hidden" name="thread" value="on" />
            <input type="hidden" name="changelog" value="on" />
            <p className="paragraph-xs muted">A pasted file fills in its own subject, date and where it goes.</p>
            <div>
              <Button.Root type="submit" variant="primary" size="small">
                Start draft
              </Button.Root>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
