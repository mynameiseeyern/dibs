import Link from "next/link";
import { notFound } from "next/navigation";
import * as Button from "@/components/ui/button";
import { isAdmin } from "@/lib/admin-access";
import { consoleStore } from "@/lib/console-store";
import { listCount, previewHtml } from "@/lib/releases";
import { formatStamp } from "@/lib/time";
import { deleteRelease, postToApp, saveRelease, sendEmail, sendTest } from "../actions";
import { ReleasePills } from "../ReleasePills";

export const metadata = { title: "Release" };
export const dynamic = "force-dynamic";
// Emailing the list runs in this page's actions and can take most of a minute.
export const maxDuration = 60;

/** Write a release, see the email, then post it in the app and email it. Each happens once. */
export default async function Release({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  if (!(await isAdmin())) notFound();
  const { id } = await params;
  const sp = await searchParams;
  const r = await consoleStore.getRelease(id);
  if (!r) notFound();
  const list = r.email ? await listCount(r.id) : null;
  const toSend = list ? Math.max(0, list.subscribed - list.sent) : null;

  return (
    <main className="page">
      <Link href="/admin/releases" className="label-sm">
        ← Releases
      </Link>
      <header className="admin-head">
        <div>
          <h1 className="title-h3">{r.subject}</h1>
          <p className="paragraph-sm muted">
            <code className="code">{r.id}</code>
            {r.posted_at ? ` · posted ${formatStamp(r.posted_at)}` : ""}
            {r.emailed_at ? ` · emailed ${formatStamp(r.emailed_at)}` : ""}
          </p>
        </div>
        <div className="admin-form__row">
          <ReleasePills r={r} />
        </div>
      </header>

      {sp.ok && (
        <p className="paragraph-sm admin-pill admin-pill--on" role="status" style={{ alignSelf: "flex-start", whiteSpace: "normal" }}>
          {sp.ok}
        </p>
      )}
      {sp.error && (
        <p className="paragraph-sm admin-pill admin-pill--warn" role="alert" style={{ alignSelf: "flex-start", whiteSpace: "normal" }}>
          {sp.error}
        </p>
      )}

      <div className="admin-cols">
        <section className="admin-card" aria-labelledby="ed-h">
          <h2 id="ed-h" className="label-lg">Write</h2>
          <form action={saveRelease.bind(null, r.id)} className="admin-form">
            <label className="admin-field">
              <span className="label-sm">Subject</span>
              <input name="subject" className="admin-input" defaultValue={r.subject} maxLength={120} required />
            </label>
            <label className="admin-field">
              <span className="label-sm">Preheader, the line after the subject in an inbox</span>
              <input name="preheader" className="admin-input" defaultValue={r.preheader} maxLength={200} />
            </label>
            <label className="admin-field">
              <span className="label-sm">Date</span>
              <input name="date" type="date" className="admin-input" defaultValue={r.date} style={{ maxWidth: 200 }} />
            </label>
            <label className="admin-field">
              <span className="label-sm">App version it&rsquo;s about, shown on the card in Updates (e.g. 1.3.0)</span>
              <input name="app_version" className="admin-input" defaultValue={r.app_version ?? ""} placeholder="1.3.0" inputMode="decimal" pattern="\d+(\.\d+){0,3}" maxLength={20} style={{ maxWidth: 200 }} />
            </label>
            <label className="admin-field">
              <span className="label-sm">Note, in markdown</span>
              <textarea name="markdown" className="admin-textarea" defaultValue={r.markdown} maxLength={20000} />
            </label>
            <fieldset className="admin-form__row">
              <legend className="label-sm" style={{ width: "100%", marginBottom: "var(--space-2)" }}>
                Where it goes
              </legend>
              <label className="admin-check paragraph-sm">
                <input type="checkbox" name="thread" defaultChecked={r.thread} /> In the app
              </label>
              <label className="admin-check paragraph-sm">
                <input type="checkbox" name="email" defaultChecked={r.email} /> Email
              </label>
              <label className="admin-check paragraph-sm">
                <input type="checkbox" name="changelog" defaultChecked={r.changelog} /> Changelog
              </label>
            </fieldset>
            <p className="paragraph-xs muted">Australian spelling, sentence case, like a mate in the group chat. The changelog is public once it&rsquo;s posted or emailed.</p>
            <div>
              <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
                Save
              </Button.Root>
            </div>
          </form>
        </section>

        <div className="flex flex-col gap-6">
          <section className="admin-card" aria-labelledby="go-h">
            <h2 id="go-h" className="label-lg">Send it out</h2>
            <p className="paragraph-xs muted">Save first: these send what&rsquo;s saved.</p>
            {r.thread && (
              <form action={postToApp.bind(null, r.id)} className="admin-form">
                <Button.Root type="submit" variant="primary" size="small" disabled={Boolean(r.posted_at)}>
                  {r.posted_at ? "Posted in the app" : "Post to Updates in the app"}
                </Button.Root>
                <span className="paragraph-xs muted">Everyone with an account. No push, just the unread dot.</span>
              </form>
            )}
            {r.email && (
              <>
                <form action={sendTest.bind(null, r.id)}>
                  <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
                    Email me a test
                  </Button.Root>
                </form>
                <form action={sendEmail.bind(null, r.id)} className="admin-form">
                  <Button.Root type="submit" variant="primary" mode={r.emailed_at ? "lighter" : "filled"} size="small" disabled={toSend === 0}>
                    {toSend === null ? "Email the beta list" : toSend === 0 ? "Everyone has it" : `Email ${toSend} ${toSend === 1 ? "person" : "people"}`}
                  </Button.Root>
                  <span className="paragraph-xs muted">
                    {list ? `${list.subscribed} on the beta list, ${list.sent} already have it.` : "Only people who said yes to beta updates."} Sending can take up to a minute.
                  </span>
                </form>
              </>
            )}
            {r.changelog && (r.posted_at || r.emailed_at) && (
              <a href={`/changelog#${r.id}`} target="_blank" rel="noreferrer" className="label-sm">
                See it on the changelog ↗
              </a>
            )}
          </section>

          <section className="admin-card" aria-labelledby="pv-h">
            <h2 id="pv-h" className="label-lg">The email</h2>
            <iframe title="Email preview" className="admin-frame" sandbox="" srcDoc={previewHtml(r)} />
          </section>

          {!r.posted_at && !r.emailed_at && (
            <form action={deleteRelease.bind(null, r.id)}>
              <Button.Root type="submit" variant="error" mode="ghost" size="small">
                Delete draft
              </Button.Root>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
