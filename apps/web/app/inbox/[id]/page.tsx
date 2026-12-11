// One feedback thread on the web: your messages on the right, the team's on the left, status
// changes as small lines between, and a reply box underneath.

import { notFound } from "next/navigation";
import { KIND_LABEL, isDone } from "@dibs/shared/inbox";
import { Wordmark } from "@/components/Logo";
import { currentOrganiser } from "@/lib/auth";
import { InboxError, loadThread, TEAM_NAME } from "@/lib/inbox-ops";
import { DibbyMark } from "@/components/Logo";
import { SignedOut } from "../SignedOut";
import { Composer } from "../Composer";
import { StatusChip, clock, dayStamp } from "../bits";
import { reply } from "../actions";

export const metadata = { title: "Feedback" };
export const dynamic = "force-dynamic";

export default async function Thread({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const me = await currentOrganiser();
  if (!me) return <SignedOut next={`/inbox/${id}`} />;

  const view = await loadThread(me.id, id).catch((e) => {
    if (e instanceof InboxError && e.status === 404) return null;
    throw e;
  });
  if (!view) notFound();
  const { thread, messages } = view;

  let lastDay = "";
  return (
    <main className="page">
      <header className="topbar">
        <Wordmark href="/home" />
        <a className="label-sm muted" href="/inbox">
          <i className="ri-arrow-left-line db-icon" aria-hidden="true" />{" "}
          Updates and announcements
        </a>
      </header>

      <section className="section db-stack">
        <p className="flex items-center gap-2">
          <StatusChip status={thread.status} />
          <span className="paragraph-sm muted">{KIND_LABEL[thread.kind]}</span>
        </p>
        <h1 className="title-h4">{thread.title}</h1>
      </section>

      <section className="section db-chat" aria-label="Messages">
        {messages.map((m) => {
          const day = dayStamp(m.created_at);
          const showDay = day !== lastDay;
          lastDay = day;
          return (
            <div key={m.id} className="flex flex-col gap-2">
              {showDay && (
                <p className="label-xs muted text-center uppercase">{day}</p>
              )}
              {m.from === "system" ? (
                <p className="paragraph-xs muted text-center">{m.body}</p>
              ) : (
                <div
                  className={`flex flex-col gap-1 ${m.from === "person" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`db-msg${m.from === "person" ? " db-msg--mine" : ""}`}
                  >
                    <div className="db-msg__bubble">
                      {m.from === "team" && (
                        <span className="db-msg__name inline-flex items-center gap-1">
                          <DibbyMark size={16} />
                          {m.author ?? TEAM_NAME}
                        </span>
                      )}
                      <p style={{ whiteSpace: "pre-wrap" }}>{m.body}</p>
                      {m.photos?.length ? (
                        <div className="flex flex-wrap gap-2 pt-2">
                          {m.photos.map((p) => (
                            <a
                              key={p}
                              href={`/inbox/shot?path=${encodeURIComponent(p)}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element -- a private screenshot, served by our own route */}
                              <img
                                src={`/inbox/shot?path=${encodeURIComponent(p)}`}
                                alt="Screenshot"
                                className="h-32 w-auto rounded-lg object-cover"
                                loading="lazy"
                              />
                            </a>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <span className="db-msg__time">{clock(m.created_at)}</span>
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="section db-stack" aria-label="Reply">
        {isDone(thread.status) && (
          <p className="paragraph-sm muted">
            This one&rsquo;s {thread.status === "fixed" ? "fixed" : "closed"}.
            Reply if it&rsquo;s still not right and we&rsquo;ll reopen it.
          </p>
        )}
        <Composer
          action={reply.bind(null, thread.id)}
          placeholder={`Reply to ${TEAM_NAME}`}
          submitLabel="Send"
        />
      </section>
    </main>
  );
}
