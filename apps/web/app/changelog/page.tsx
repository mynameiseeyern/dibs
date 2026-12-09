import type { Metadata } from "next";
import { markdownToPageHtml } from "@dibs/email";
import { AccountButton } from "@/components/AccountButton";
import { Wordmark } from "@/components/Logo";
import { SiteFooter } from "@/components/SiteFooter";
import * as Button from "@/components/ui/button";
import { consoleStore } from "@/lib/console-store";
import { whoIsHere } from "@/lib/viewer";
import "./changelog.css";

export const metadata: Metadata = {
  title: "What's new",
  description: "Everything that's shipped in Dibby, newest first. Built in public by one person in Sydney.",
  robots: { index: true, follow: true },
  alternates: { canonical: "/changelog" },
};
export const dynamic = "force-dynamic";

const longDate = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * The public changelog: releases written in /admin/releases that are ticked for it and already
 * posted in the app or emailed. Nothing here is personal.
 */
export default async function Changelog() {
  const [here, releases] = await Promise.all([whoIsHere(), consoleStore.listChangelog().catch(() => [])]);
  return (
    <main className="page changelog">
      <header className="topbar">
        <Wordmark href="/" />
        <AccountButton here={here} />
      </header>

      <section className="section">
        <h1 className="title-h2">What&rsquo;s new</h1>
        <p className="paragraph-lg muted">Everything that&rsquo;s shipped, newest first. It&rsquo;s built in public by one person in Sydney, and what you send in Updates and feedback shapes what&rsquo;s next.</p>
      </section>

      {releases.length === 0 ? (
        <p className="paragraph-md muted">Nothing here yet. Check back soon.</p>
      ) : (
        <div className="changelog__list">
          {releases.map((r) => (
            <article key={r.id} id={r.id} className="changelog__entry">
              <p className="label-sm changelog__date">
                <time dateTime={r.date}>{longDate(r.date)}</time>
              </p>
              <h2 className="title-h4">
                <a href={`#${r.id}`} style={{ color: "inherit", textDecoration: "none" }}>
                  {r.subject}
                </a>
              </h2>
              <div className="changelog__body" dangerouslySetInnerHTML={{ __html: markdownToPageHtml(r.markdown) }} />
            </article>
          ))}
        </div>
      )}

      <Button.Root asChild variant="primary" size="large" block>
        <a href="/new">Make a plan</a>
      </Button.Root>

      <SiteFooter />
    </main>
  );
}
