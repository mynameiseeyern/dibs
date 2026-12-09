import Link from "next/link";
import { notFound } from "next/navigation";
import { FEEDBACK_STATUSES, KIND_LABEL, STATUS_LABEL } from "@dibs/shared/inbox";
import { Wordmark } from "@/components/Logo";
import * as Button from "@/components/ui/button";
import { isAdmin } from "@/lib/admin-access";
import { inbox } from "@/lib/inbox";
import { TEAM_NAME } from "@/lib/inbox-ops";
import { store } from "@/lib/store";
import { formatStamp } from "@/lib/time";
import { flag, move, reply } from "../actions";
import { RequestPicker } from "../../requests/RequestPicker";
import { ReplyForm } from "./ReplyForm";

export const metadata = { title: "Inbox thread" };
export const dynamic = "force-dynamic";

/** One thread: what they said, with their device, and Ee's reply, status and flags. */
export default async function Thread({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) notFound();
  const { id } = await params;
  const t = await inbox.getThread(id);
  if (!t) notFound();
  const [messages, profile, account, updates] = await Promise.all([
    inbox.messages(t.id),
    store.getProfile(t.user_id).catch(() => null),
    inbox.account(t.user_id).catch(() => ({ email: null, created_at: null })),
    inbox.listUpdates().catch(() => []),
  ]);
  const name = profile ? `${profile.first_name} ${profile.last_name}`.trim() : "Someone";
  const titleOf = new Map(updates.map((u) => [u.note_id, u.title]));

  return (
    <main className="page">
      <header className="topbar">
        <Wordmark />
      </header>
      <Link href="/admin/inbox" className="label-sm">
        ← Inbox
      </Link>
      <h1 className="title-h3">{t.title}</h1>
      <p className="paragraph-sm muted">
        {KIND_LABEL[t.kind]} · {STATUS_LABEL[t.status]} · {name}
        {account.email ? ` · ${account.email}` : ""}
        {account.created_at ? ` · joined ${formatStamp(account.created_at)}` : ""}
      </p>

      {messages.map((m) =>
        m.from === "system" ? (
          <p key={m.id} className="paragraph-xs muted">
            {m.body} · {formatStamp(m.created_at)}
          </p>
        ) : (
          <section key={m.id} className="db-card section">
            <p className="label-sm">
              {m.from === "team" ? TEAM_NAME : name} <span className="paragraph-xs muted">· {formatStamp(m.created_at)}</span>
            </p>
            {m.reply_to_update && <p className="paragraph-xs muted">Replying to “{titleOf.get(m.reply_to_update) ?? m.reply_to_update}”</p>}
            <p className="paragraph-md" style={{ whiteSpace: "pre-wrap" }}>
              {m.body}
            </p>
            {m.photo_paths.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {m.photo_paths.map((p) => (
                  <a key={p} href={`/admin/inbox/shot?path=${encodeURIComponent(p)}`} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- access-checked route; not for next/image */}
                    <img src={`/admin/inbox/shot?path=${encodeURIComponent(p)}`} alt="Their screenshot" style={{ maxHeight: 240, borderRadius: "var(--radius-md)" }} />
                  </a>
                ))}
              </div>
            )}
            {m.from === "person" && Object.keys(m.context).length > 0 && (
              <p className="paragraph-xs muted">{[m.context.platform, m.context.app_version, m.context.os, m.context.device, m.context.screen].filter(Boolean).join(" · ")}</p>
            )}
          </section>
        ),
      )}

      <ReplyForm action={reply.bind(null, t.id)} />

      <section className="db-card section">
        <h2 className="label-lg">Status they see</h2>
        <div className="flex flex-wrap gap-2">
          {FEEDBACK_STATUSES.filter((s) => s !== t.status && s !== "fixed").map((s) => (
            <form key={s} action={move.bind(null, t.id)}>
              <input type="hidden" name="status" value={s} />
              <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
                {STATUS_LABEL[s]}
              </Button.Root>
            </form>
          ))}
        </div>
        {t.status !== "fixed" && (
          <form action={move.bind(null, t.id)} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="status" value="fixed" />
            <select name="fixed_in" className="paragraph-sm" aria-label="Fixed in" defaultValue="">
              <option value="">Fixed, no update yet</option>
              {updates.map((u) => (
                <option key={u.note_id} value={u.note_id}>
                  Fixed in “{u.title}”
                </option>
              ))}
            </select>
            <Button.Root type="submit" variant="primary" mode="lighter" size="small">
              Mark fixed
            </Button.Root>
          </form>
        )}
        <p className="paragraph-xs muted">Each change adds a line in their thread and sends a push.</p>
      </section>

      <RequestPicker threadId={t.id} />

      <section className="db-card section">
        <h2 className="label-lg">Just for you</h2>
        <form action={flag.bind(null, t.id)}>
          <input type="hidden" name="needs_reply" value={t.needs_reply ? "false" : "true"} />
          <Button.Root type="submit" variant="neutral" mode="ghost" size="small">
            {t.needs_reply ? "Mark as handled" : "Mark as needs reply"}
          </Button.Root>
        </form>
        <form action={flag.bind(null, t.id)} className="flex flex-wrap items-center gap-2">
          <input name="tag" defaultValue={t.tag ?? ""} placeholder="Tag (bug, idea, question, praise)" aria-label="Tag" className="paragraph-sm" maxLength={30} />
          <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
            Save tag
          </Button.Root>
        </form>
        <form action={flag.bind(null, t.id)} className="flex flex-wrap items-center gap-2">
          <input name="title" defaultValue={t.title} aria-label="Title" className="paragraph-sm" maxLength={80} />
          <Button.Root type="submit" variant="neutral" mode="stroke" size="small">
            Rename
          </Button.Root>
        </form>
      </section>
    </main>
  );
}
