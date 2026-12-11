import { INBOX_NAME, loadInbox } from "@/lib/inbox-ops";

/** The pinned row on /home: what's newest in Updates and announcements, with a count when something's unread. */
export async function InboxRow({ userId }: { userId: string }) {
  const inbox = await loadInbox(userId).catch(() => null);
  if (!inbox) return null;
  const newest =
    inbox.threads.find((t) => t.unread) ??
    inbox.updates.find((u) => u.unread) ??
    inbox.updates[0] ??
    null;
  const line = !newest
    ? "What’s new, and where to send us feedback"
    : "preview" in newest
      ? newest.preview
      : newest.title;
  return (
    <a
      href="/inbox"
      className="db-card flex min-h-11 items-center gap-3 hover:bg-bg-weak-50"
      style={{ color: "inherit", textDecoration: "none" }}
    >
      <span className="flex size-10 flex-none items-center justify-center rounded-full bg-primary-lighter text-primary-dark">
        <i className="ri-megaphone-line db-icon" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="label-md">{INBOX_NAME}</span>
        <span className="paragraph-sm muted truncate">{line}</span>
      </span>
      {inbox.unread > 0 ? (
        <span
          className="label-xs flex h-6 min-w-6 flex-none items-center justify-center rounded-full bg-primary-base px-2 text-static-white"
          aria-label={`${inbox.unread} new`}
        >
          {inbox.unread}
        </span>
      ) : (
        <i className="ri-arrow-right-s-line db-icon muted" aria-hidden="true" />
      )}
    </a>
  );
}
