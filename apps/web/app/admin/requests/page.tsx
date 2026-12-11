import Link from "next/link";
import { notFound } from "next/navigation";
import { KIND_LABEL } from "@dibs/shared/inbox";
import * as Button from "@/components/ui/button";
import { isAdmin } from "@/lib/admin-access";
import { consoleStore, REQUEST_STATUS_LABEL, REQUEST_STATUSES, type RequestStatus } from "@/lib/console-store";
import { requestVotes } from "@/lib/community";
import { formatStamp } from "@/lib/time";
import { createRequest, linkThread } from "./actions";

export const metadata = { title: "Feature requests" };
export const dynamic = "force-dynamic";

const PILL: Record<RequestStatus, string> = {
  open: "admin-pill",
  planned: "admin-pill admin-pill--brand",
  building: "admin-pill admin-pill--warn",
  shipped: "admin-pill admin-pill--on",
  not_doing: "admin-pill",
};

/**
 * Feature requests: ideas from Updates, grouped so similar asks count together.
 * Left: every request by how many people asked. Right: ideas not linked to one yet.
 */
export default async function Requests({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  if (!(await isAdmin())) notFound();
  const show = (await searchParams).show;
  const [requests, asks, unlinked] = await Promise.all([
    consoleStore.listRequests().catch(() => null),
    consoleStore.askCounts().catch(() => new Map<string, { threads: number; people: number }>()),
    consoleStore.unlinkedThreads().catch(() => []),
  ]);
  const voting = await requestVotes((requests ?? []).map((r) => r.id)).catch(() => null);
  const done = (s: RequestStatus) => s === "shipped" || s === "not_doing";
  const rows = (requests ?? [])
    .filter((r) => (show === "done" ? done(r.status) : !done(r.status)))
    .map((r) => ({ ...r, ...(asks.get(r.id) ?? { threads: 0, people: 0 }) }))
    .sort((a, b) => b.people - a.people || REQUEST_STATUSES.indexOf(a.status) - REQUEST_STATUSES.indexOf(b.status) || b.updated_at.localeCompare(a.updated_at));
  const pickable = (requests ?? []).filter((r) => !done(r.status));

  return (
    <main className="page">
      <header className="admin-head">
        <div>
          <h1 className="title-h3">Feature requests</h1>
          <p className="paragraph-sm muted">Ideas from the inbox, grouped. Moving one to Planned or Shipped can tell everyone who asked.</p>
        </div>
        <form action={createRequest} className="admin-form__row">
          <input type="hidden" name="go" value="1" />
          <input name="title" className="admin-input" placeholder="New request" aria-label="New request" maxLength={80} required style={{ width: 240 }} />
          <Button.Root type="submit" variant="primary" size="small">
            Add
          </Button.Root>
        </form>
      </header>

      <div className="admin-cols">
        <section className="admin-card" aria-labelledby="req-h">
          <div className="admin-card__head">
            <h2 id="req-h" className="label-lg">
              {show === "done" ? "Shipped and not doing" : "Open"}
            </h2>
            <Link href={show === "done" ? "/admin/requests" : "/admin/requests?show=done"} className="label-sm">
              {show === "done" ? "Show open" : "Show shipped and not doing"}
            </Link>
          </div>
          {requests === null ? (
            <p className="paragraph-sm muted">Couldn&rsquo;t read requests. Has migration 0035 been run?</p>
          ) : rows.length === 0 ? (
            <p className="paragraph-sm muted">{show === "done" ? "Nothing here yet." : "No requests yet. Link an idea on the right, or add one."}</p>
          ) : (
            <div className="admin-list">
              {rows.map((r) => (
                <Link key={r.id} href={`/admin/requests/${r.id}`} className="admin-row">
                  <span className="admin-row__main">
                    <span className="admin-row__title label-md">{r.title}</span>
                    <span className="paragraph-xs muted">
                      {r.people} {r.people === 1 ? "person" : "people"}
                      {r.threads > r.people ? ` · ${r.threads} threads` : ""}
                      {voting?.shown.has(r.id) ? ` · in Updates, ${voting.votes.get(r.id) ?? 0} ${(voting.votes.get(r.id) ?? 0) === 1 ? "upvote" : "upvotes"}` : ""} · updated {formatStamp(r.updated_at)}
                    </span>
                  </span>
                  <span className="admin-row__end">
                    {r.linear_key && <span className="admin-pill">{r.linear_key}</span>}
                    <span className={PILL[r.status]}>{REQUEST_STATUS_LABEL[r.status]}</span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="admin-card" aria-labelledby="unl-h">
          <h2 id="unl-h" className="label-lg">Not linked yet</h2>
          <p className="paragraph-xs muted">Ideas and other feedback, newest first. Bugs and closed threads are left out.</p>
          {unlinked.length === 0 ? (
            <p className="paragraph-sm muted">All linked.</p>
          ) : (
            <div className="admin-list">
              {unlinked.map((t) => (
                <div key={t.id} className="admin-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
                  <Link href={`/admin/inbox/${t.id}`} className="admin-row__main">
                    <span className="admin-row__title label-sm">{t.title}</span>
                    <span className="paragraph-xs muted">
                      {KIND_LABEL[t.kind]} · {formatStamp(t.last_message_at)}
                    </span>
                  </Link>
                  <form action={linkThread.bind(null, t.id)} className="admin-form__row">
                    <select name="request_id" className="admin-select paragraph-sm" aria-label={`Request for ${t.title}`} defaultValue="new" style={{ flex: 1, minWidth: 0 }}>
                      <option value="new">New request from this</option>
                      {pickable.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                    <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
                      Link
                    </Button.Root>
                  </form>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
