import Link from "next/link";
import { notFound } from "next/navigation";
import { KIND_LABEL, STATUS_LABEL } from "@dibs/shared/inbox";
import * as Button from "@/components/ui/button";
import { isAdmin } from "@/lib/admin-access";
import { consoleStore, REQUEST_STATUS_LABEL, REQUEST_STATUSES } from "@/lib/console-store";
import { inbox } from "@/lib/inbox";
import { linearReady } from "@/lib/linear";
import { store } from "@/lib/store";
import { formatStamp } from "@/lib/time";
import { requestVotes } from "@/lib/community";
import { showForVotes } from "../vote-actions";
import { deleteRequest, linkLinear, linkThread, makeLinearIssue, moveRequest, saveRequest } from "../actions";

export const metadata = { title: "Feature request" };
export const dynamic = "force-dynamic";

/** One request: who asked, where it's at, its Linear issue, and Ee's notes. */
export default async function Request({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) notFound();
  const { id } = await params;
  const r = await consoleStore.getRequest(id);
  if (!r) notFound();
  const [threads, updates, voting] = await Promise.all([
    consoleStore.threadsFor(r.id),
    inbox.listUpdates().catch(() => []),
    requestVotes([r.id]).catch(() => null),
  ]);
  const shown = voting?.shown.has(r.id) ?? false;
  const votes = voting?.votes.get(r.id) ?? 0;
  const votable = r.status === "open" || r.status === "planned" || r.status === "building";
  const names = new Map(
    await Promise.all(
      [...new Set(threads.map((t) => t.user_id))].map(async (u) => {
        const p = await store.getProfile(u).catch(() => null);
        return [u, p ? `${p.first_name} ${p.last_name}`.trim() || "Someone" : "Someone"] as const;
      }),
    ),
  );
  const shippedIn = r.shipped_in ? updates.find((u) => u.note_id === r.shipped_in) : null;
  const toTell = threads.filter((t) => t.status !== "closed" && t.status !== "fixed").length;

  return (
    <main className="page">
      <Link href="/admin/requests" className="label-sm">
        ← Feature requests
      </Link>
      <header className="admin-head">
        <div>
          <h1 className="title-h3">{r.title}</h1>
          <p className="paragraph-sm muted">
            {REQUEST_STATUS_LABEL[r.status]} · {names.size} {names.size === 1 ? "person" : "people"} asked · since {formatStamp(r.created_at)}
            {shippedIn ? ` · shipped in “${shippedIn.title}”` : ""}
          </p>
        </div>
      </header>

      <div className="admin-cols">
        <div className="flex flex-col gap-6">
          <section className="admin-card" aria-labelledby="who-h">
            <h2 id="who-h" className="label-lg">Who asked</h2>
            {threads.length === 0 ? (
              <p className="paragraph-sm muted">No threads linked yet. Link one from its inbox page or the requests list.</p>
            ) : (
              <div className="admin-list">
                {threads.map((t) => (
                  <div key={t.id} className="admin-row">
                    <Link href={`/admin/inbox/${t.id}`} className="admin-row__main">
                      <span className="admin-row__title label-sm">{t.title}</span>
                      <span className="paragraph-xs muted">
                        {names.get(t.user_id)} · {KIND_LABEL[t.kind]} · {STATUS_LABEL[t.status]} · {formatStamp(t.last_message_at)}
                      </span>
                    </Link>
                    <form action={linkThread.bind(null, t.id)} className="admin-row__end">
                      <input type="hidden" name="request_id" value="" />
                      <Button.Root type="submit" variant="neutral" mode="ghost" size="small">
                        Unlink
                      </Button.Root>
                    </form>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="admin-card" aria-labelledby="notes-h">
            <h2 id="notes-h" className="label-lg">Details</h2>
            <form action={saveRequest.bind(null, r.id)} className="admin-form">
              <label className="admin-field">
                <span className="label-sm">Title</span>
                <input name="title" className="admin-input" defaultValue={r.title} maxLength={80} required />
              </label>
              <label className="admin-field">
                <span className="label-sm">Notes, just for you</span>
                <textarea name="notes" className="admin-textarea admin-textarea--short" defaultValue={r.notes} maxLength={4000} />
              </label>
              <div>
                <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
                  Save
                </Button.Root>
              </div>
            </form>
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section className="admin-card" aria-labelledby="vote-h">
            <h2 id="vote-h" className="label-lg">Votes in Updates</h2>
            {voting === null ? (
              <p className="paragraph-sm muted">Couldn&rsquo;t read votes. Has migration 0043 been run?</p>
            ) : (
              <>
                <p className="paragraph-sm">
                  {votes} {votes === 1 ? "upvote" : "upvotes"}
                  {shown ? (votable ? " · showing in everyone’s Updates" : " · hidden while it’s " + REQUEST_STATUS_LABEL[r.status]) : " · not shown"}
                </p>
                <p className="paragraph-xs muted">Shown with its title and status only, never your notes or who asked. Shipped and Not doing drop off by themselves.</p>
                <form action={showForVotes.bind(null, r.id, !shown)}>
                  <Button.Root type="submit" variant={shown ? "neutral" : "primary"} mode={shown ? "stroke" : "filled"} size="small">
                    {shown ? "Take it down" : "Put it up for votes"}
                  </Button.Root>
                </form>
              </>
            )}
          </section>

          <section className="admin-card" aria-labelledby="st-h">
            <h2 id="st-h" className="label-lg">Status</h2>
            <form action={moveRequest.bind(null, r.id)} className="admin-form">
              <select name="status" className="admin-select paragraph-sm" defaultValue={r.status} aria-label="Status">
                {REQUEST_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {REQUEST_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              <select name="shipped_in" className="admin-select paragraph-sm" defaultValue={r.shipped_in ?? ""} aria-label="Shipped in">
                <option value="">If shipped: no update yet</option>
                {updates.map((u) => (
                  <option key={u.note_id} value={u.note_id}>
                    Shipped in “{u.title}”
                  </option>
                ))}
              </select>
              {toTell > 0 && (
                <label className="admin-check paragraph-sm">
                  <input type="checkbox" name="tell" defaultChecked />
                  Tell the {toTell} {toTell === 1 ? "person" : "people"} who asked
                </label>
              )}
              <p className="paragraph-xs muted">Planned and Building move their threads to Planned. Shipped marks them Fixed. Each gets a line in their thread and a push.</p>
              <div>
                <Button.Root type="submit" variant="primary" size="small">
                  Save status
                </Button.Root>
              </div>
            </form>
          </section>

          <section className="admin-card" aria-labelledby="lin-h">
            <h2 id="lin-h" className="label-lg">Linear</h2>
            {r.linear_url ? (
              <p className="paragraph-sm">
                <a href={r.linear_url} target="_blank" rel="noreferrer" className="label-sm">
                  {r.linear_key ?? "Open issue"} ↗
                </a>
              </p>
            ) : linearReady() ? (
              <form action={makeLinearIssue.bind(null, r.id)}>
                <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
                  Make a Linear issue
                </Button.Root>
              </form>
            ) : (
              <p className="paragraph-xs muted">Set LINEAR_API_KEY on Vercel to make issues from here. Or paste a link below.</p>
            )}
            <form action={linkLinear.bind(null, r.id)} className="admin-form__row">
              <input name="linear_url" className="admin-input" defaultValue={r.linear_url ?? ""} placeholder="https://linear.app/arvo/issue/ARV-…" aria-label="Linear issue link" style={{ flex: 1, minWidth: 0 }} />
              <Button.Root type="submit" variant="neutral" mode="ghost" size="small">
                {r.linear_url ? "Change" : "Link"}
              </Button.Root>
            </form>
          </section>

          <form action={deleteRequest.bind(null, r.id)}>
            <Button.Root type="submit" variant="error" mode="ghost" size="small">
              Delete request
            </Button.Root>
          </form>
        </div>
      </div>
    </main>
  );
}
