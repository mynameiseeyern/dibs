import Link from "next/link";
import { notFound } from "next/navigation";
import { KIND_LABEL, STATUS_LABEL, isKind, isStatus, type FeedbackKind, type FeedbackStatus } from "@dibs/shared/inbox";
import { Wordmark } from "@/components/Logo";
import { isAdmin } from "@/lib/admin-access";
import { inbox } from "@/lib/inbox";
import { formatStamp } from "@/lib/time";

export const metadata = { title: "Inbox" };
export const dynamic = "force-dynamic";

const HOUR = 3600 * 1000;

const FILTERS: { key: string; label: string; needsReply?: boolean; kind?: FeedbackKind; status?: FeedbackStatus }[] = [
  { key: "", label: "Needs reply", needsReply: true },
  { key: "all", label: "All" },
  { key: "bug", label: "Bugs", kind: "bug" },
  { key: "idea", label: "Ideas", kind: "idea" },
  { key: "planned", label: "Planned", status: "planned" },
];

/** Updates and announcements (P-ARV-4): everyone's threads, the ones waiting on a reply first. Same access as /admin/reports. */
export default async function Inbox({ searchParams }: { searchParams: Promise<{ show?: string; kind?: string; status?: string }> }) {
  if (!(await isAdmin())) notFound();
  const sp = await searchParams;
  const filter = FILTERS.find((f) => f.key === (sp.show ?? "")) ?? FILTERS[0]!;
  const threads = await inbox
    .listAllThreads({
      needsReply: filter.needsReply,
      kind: filter.kind ?? (isKind(sp.kind) ? sp.kind : undefined),
      status: filter.status ?? (isStatus(sp.status) ? sp.status : undefined),
    })
    .catch(() => null);
  const last = threads ? await inbox.lastMessages(threads.map((t) => t.id)) : new Map();
  const updates = await inbox.listUpdates().catch(() => []);

  return (
    <main className="page">
      <header className="topbar">
        <Wordmark />
      </header>
      <h1 className="title-h3">Updates and announcements</h1>
      <nav className="flex flex-wrap gap-2" aria-label="Show">
        {FILTERS.map((f) => (
          <Link key={f.key} href={f.key ? `/admin/inbox?show=${f.key}` : "/admin/inbox"} className={f === filter ? "label-sm" : "paragraph-sm muted"} aria-current={f === filter ? "page" : undefined}>
            {f.label}
          </Link>
        ))}
      </nav>

      {threads === null ? (
        <p className="muted">Couldn&rsquo;t read the inbox. Has migration 0033 been run?</p>
      ) : threads.length === 0 ? (
        <p className="muted">{filter.needsReply ? "All caught up." : "Nothing here yet."}</p>
      ) : (
        threads.map((t) => {
          const m = last.get(t.id);
          const hours = Math.floor((Date.now() - Date.parse(t.last_message_at)) / HOUR);
          return (
            <Link key={t.id} href={`/admin/inbox/${t.id}`} className="db-card section">
              <span className="label-lg">{t.title}</span>
              <span className={t.needs_reply && hours >= 20 ? "label-sm text-error-base" : "paragraph-xs muted"}>
                {KIND_LABEL[t.kind]} · {STATUS_LABEL[t.status]}
                {t.tag ? ` · ${t.tag}` : ""} · {t.needs_reply ? `waiting ${hours}h` : `last ${formatStamp(t.last_message_at)}`}
              </span>
              {m && (
                <span className="paragraph-sm muted">
                  {m.from === "person" ? "" : m.from === "team" ? "You: " : ""}
                  {m.body.length > 140 ? `${m.body.slice(0, 139)}…` : m.body}
                </span>
              )}
            </Link>
          );
        })
      )}

      <h2 className="title-h5">Posted updates</h2>
      {updates.length === 0 ? (
        <p className="paragraph-sm muted">
          None yet. Post one with <code className="code">pnpm release-notes post release-notes/&lt;file&gt;.md</code>.
        </p>
      ) : (
        <ul className="paragraph-sm">
          {updates.map((u) => (
            <li key={u.note_id}>
              {u.title} <span className="muted">· {formatStamp(u.posted_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
