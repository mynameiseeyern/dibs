// Updates (P-ARV-4), the web side of the app's inbox: posts from the team, then your
// own threads, open ones first. Accounts only.

import { isDone } from "@dibs/shared/inbox";
import { Wordmark } from "@/components/Logo";
import * as Button from "@/components/ui/button";
import { currentOrganiser } from "@/lib/auth";
import { INBOX_NAME, loadInbox, markUpdatesRead } from "@/lib/inbox-ops";
import { SignedOut } from "./SignedOut";
import { StatusChip, UpdateCard, dayStamp } from "./bits";
import { ReactionBar, RequestList } from "./Community";

export const metadata = { title: INBOX_NAME };
export const dynamic = "force-dynamic";

export default async function Inbox() {
  const me = await currentOrganiser();
  if (!me) return <SignedOut next="/inbox" />;

  const inbox = await loadInbox(me.id);
  // Seeing the page reads the updates (the cards keep their New dot for this visit).
  if (inbox.updates.some((u) => u.unread))
    await markUpdatesRead(me.id).catch(() => {});

  const open = inbox.threads.filter((t) => !isDone(t.status));
  const done = inbox.threads.filter((t) => isDone(t.status));

  return (
    <main
      className="page"
      style={{ paddingBottom: "calc(var(--space-16) + 56px)" }}
    >
      <header className="topbar">
        <Wordmark href="/home" />
        <a className="label-sm muted" href="/home">
          <i className="ri-arrow-left-line db-icon" aria-hidden="true" /> Your
          plans
        </a>
      </header>

      <section className="section db-stack">
        <h1 className="title-h3">{INBOX_NAME}</h1>
        <p className="muted">
          What&rsquo;s new, and anything you&rsquo;ve sent us. We read every
          one.
        </p>
      </section>

      {open.length > 0 && <Threads title="Your feedback" threads={open} />}

      <section className="section db-stack" aria-labelledby="updates-h">
        <h2 id="updates-h" className="label-lg">
          What&rsquo;s new
        </h2>
        {inbox.updates.length ? (
          inbox.updates.map((u) => (
            <UpdateCard key={u.id} update={u}>
              {u.reactions && <ReactionBar updateId={u.id} reactions={u.reactions} />}
            </UpdateCard>
          ))
        ) : (
          <p className="paragraph-sm muted">
            Nothing yet. New features and fixes will show up here.
          </p>
        )}
      </section>

      {inbox.requests?.length ? (
        <section className="section db-stack" aria-labelledby="vote-h">
          <h2 id="vote-h" className="label-lg">
            Vote on what&rsquo;s next
          </h2>
          <p className="paragraph-sm muted">Tap the ones you want. It helps me pick what to build.</p>
          <RequestList requests={inbox.requests} />
        </section>
      ) : null}

      {done.length > 0 && <Threads title="Done" threads={done} />}

      <div className="dock">
        <div className="dock__inner">
          <Button.Root asChild size="large" block>
            <a href="/inbox/new">
              <Button.Icon as="i" className="ri-chat-smile-2-line" />
              Send feedback
            </a>
          </Button.Root>
        </div>
      </div>
    </main>
  );
}

function Threads({
  title,
  threads,
}: {
  title: string;
  threads: Awaited<ReturnType<typeof loadInbox>>["threads"];
}) {
  return (
    <section className="section db-stack" aria-label={title}>
      <h2 className="label-lg">{title}</h2>
      <ul
        className="db-card flex flex-col"
        style={{ padding: 0, overflow: "hidden" }}
      >
        {threads.map((t, i) => (
          <li
            key={t.id}
            style={
              i ? { borderTop: "1px solid var(--stroke-soft-200)" } : undefined
            }
          >
            <a
              href={`/inbox/${t.id}`}
              className="flex min-h-11 items-start gap-3 p-4 hover:bg-bg-weak-50"
              style={{ color: "inherit", textDecoration: "none" }}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="label-md flex items-center gap-2">
                  {t.unread && (
                    <span
                      className="inline-block size-2 flex-none rounded-full bg-primary-base"
                      aria-label="New reply"
                    />
                  )}
                  <span className="truncate">{t.title}</span>
                </p>
                <p className="paragraph-sm muted line-clamp-2">{t.preview}</p>
              </div>
              <div className="flex flex-none flex-col items-end gap-1">
                <StatusChip status={t.status} />
                <span className="paragraph-xs muted">
                  {dayStamp(t.last_message_at)}
                </span>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
