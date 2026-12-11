// Pieces of the web inbox (P-ARV-4), matching the app's: the status chip, update posts as simple
// markdown, and dates in Sydney time.

import type { ReactNode } from "react";
import {
  STATUS_LABEL,
  updateImage,
  type FeedbackStatus,
  type InboxUpdate,
} from "@dibs/shared/inbox";
import * as Badge from "@/components/ui/badge";

const COLOUR: Record<
  FeedbackStatus,
  "faded" | "information" | "feature" | "success"
> = {
  received: "faded",
  looking: "information",
  planned: "feature",
  fixed: "success",
  closed: "faded",
};

export function StatusChip({ status }: { status: FeedbackStatus }) {
  return (
    <Badge.Root variant="lighter" color={COLOUR[status]}>
      {STATUS_LABEL[status]}
    </Badge.Root>
  );
}

const day = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(d);
/** "Today", "Yesterday" or "9 Dec", Sydney days. */
export function dayStamp(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (day(d) === day(now)) return "Today";
  if (day(d) === day(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney",
    day: "numeric",
    month: "short",
  }).format(d);
}
export const clock = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney",
    hour: "numeric",
    minute: "2-digit",
  })
    .format(new Date(iso))
    .replace(/\s/g, "")
    .toLowerCase();

/** **bold** and [links](https://…) inside a line. */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      m[1] ? (
        <strong key={m.index}>{m[1]}</strong>
      ) : (
        <a key={m.index} href={m[3]} target="_blank" rel="noreferrer">
          {m[2]}
        </a>
      ),
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** The subset of markdown release notes use: headings, paragraphs, lists, bold, links, and pictures from our own site. */
export function Markdown({ source }: { source: string }) {
  const blocks = source.replace(/\r\n?/g, "\n").split(/\n{2,}/);
  return (
    <div className="flex flex-col gap-3">
      {blocks.map((block, b) => {
        const all = block.split("\n").filter((l) => l.trim());
        const pic = all.length === 1 ? updateImage(all[0]!) : null;
        if (pic)
          return (
            // eslint-disable-next-line @next/next/no-img-element -- a GIF that plays, at its own size
            <img key={b} src={pic.url} alt={pic.alt} loading="lazy" className="block h-auto w-full rounded-2xl bg-bg-soft-200" />
          );
        const lines = all.filter((l) => !/^!\[/.test(l.trim()));
        if (!lines.length) return null;
        const heading = lines[0]!.match(/^(#{1,3})\s+(.*)$/);
        if (heading && lines.length === 1)
          return heading[1]!.length === 1 ? (
            <h3 key={b} className="title-h5">
              {inline(heading[2]!)}
            </h3>
          ) : (
            <h4 key={b} className="label-lg">
              {inline(heading[2]!)}
            </h4>
          );
        if (lines.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l))) {
          const Tag = /^\s*\d+\./.test(lines[0]!) ? "ol" : "ul";
          return (
            <Tag
              key={b}
              className={`paragraph-md muted flex flex-col gap-1 pl-5 ${Tag === "ol" ? "list-decimal" : "list-disc"}`}
            >
              {lines.map((l, i) => (
                <li key={i}>{inline(l.replace(/^\s*([-*]|\d+\.)\s+/, ""))}</li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={b} className="paragraph-md muted">
            {inline(lines.join(" "))}
          </p>
        );
      })}
    </div>
  );
}

/** An update from the team: date, title, the note (folded when long), Reply. */
export function UpdateCard({ update, children }: { update: InboxUpdate; children?: ReactNode }) {
  const long = update.markdown.length > 420;
  const body = <Markdown source={update.markdown} />;
  return (
    <article
      className="db-card flex flex-col gap-3"
      style={update.unread ? { borderColor: "var(--primary-base)" } : undefined}
    >
      <p className="label-xs muted flex items-center gap-2 uppercase">
        {update.unread && (
          <span
            className="inline-block size-2 rounded-full bg-primary-base"
            aria-label="New"
          />
        )}
        {dayStamp(update.posted_at)}
        {update.version ? ` · Version ${update.version}` : ""}
      </p>
      <h3 className="title-h5">{update.title}</h3>
      {long ? (
        <details>
          <summary className="label-sm cursor-pointer text-primary-dark">
            Read it
          </summary>
          <div className="pt-3">{body}</div>
        </details>
      ) : (
        body
      )}
      <a
        className="label-sm text-text-sub-600"
        href={`/inbox/new?update=${encodeURIComponent(update.id)}&title=${encodeURIComponent(update.title)}`}
      >
        <i className="ri-reply-line db-icon" aria-hidden="true" /> Reply
      </a>
      {children}
    </article>
  );
}
