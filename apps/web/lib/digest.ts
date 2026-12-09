import "server-only";
import { button, emailConfig, esc, h1, muted, para, renderEmail, sendEmail, senderFromEnv } from "@dibs/email";
import { KIND_LABEL } from "@dibs/shared/inbox";
import { reasonLabel } from "@dibs/shared/moderation";
import { inbox } from "./inbox";
import { siteUrl } from "./site";
import { store } from "./store";

/**
 * ARV-125: one email a morning listing what's waiting on Ee: feedback threads that need a reply,
 * and reports still open (Apple expects action within 24 hours). Nothing waiting, no email.
 * Run by the daily cron at /api/cron/digest. Goes to DIGEST_EMAIL, or the reply-to address.
 */

const HOUR = 3600 * 1000;
const age = (iso: string, now: number) => {
  const h = Math.max(0, Math.floor((now - Date.parse(iso)) / HOUR));
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface DigestResult {
  sent: boolean;
  threads: number;
  reports: number;
  reason?: string;
}

export async function sendDigest(now = Date.now()): Promise<DigestResult> {
  const [threads, reports] = await Promise.all([inbox.listAllThreads({ needsReply: true }), store.listOpenReports().catch(() => [])]);
  const counts = { threads: threads.length, reports: reports.length };
  if (!threads.length && !reports.length) return { sent: false, ...counts, reason: "nothing waiting" };
  if (!emailConfig().ready) return { sent: false, ...counts, reason: "email not set up" };

  const site = siteUrl().replace(/\/$/, "");
  const sender = senderFromEnv(site);
  const oldestFirst = [...threads].sort((a, b) => a.last_message_at.localeCompare(b.last_message_at));
  const summary = [threads.length && plural(threads.length, "thread needs a reply", "threads need a reply"), reports.length && plural(reports.length, "report is open", "reports are open")]
    .filter(Boolean)
    .join(", ");

  const parts: string[] = [h1("Waiting on you")];
  const text: string[] = [`${summary[0]!.toUpperCase()}${summary.slice(1)}.`, ""];
  if (oldestFirst.length) {
    parts.push(para(`<strong>${esc(plural(threads.length, "thread needs", "threads need"))} a reply</strong>, oldest first`));
    for (const t of oldestFirst.slice(0, 15)) {
      const url = `${site}/admin/inbox/${t.id}`;
      parts.push(para(`<a href="${esc(url)}">${esc(t.title)}</a><br>${esc(KIND_LABEL[t.kind])} · waiting ${age(t.last_message_at, now)}`));
      text.push(`- ${t.title} (${KIND_LABEL[t.kind]}, waiting ${age(t.last_message_at, now)}): ${url}`);
    }
    if (threads.length > 15) parts.push(muted(`And ${threads.length - 15} more.`));
  }
  if (reports.length) {
    const overdue = reports.filter((r) => now - Date.parse(r.created_at) >= 20 * HOUR).length;
    parts.push(para(`<strong>${esc(plural(reports.length, "open report", "open reports"))}</strong>${overdue ? `, ${overdue} close to Apple's 24 hours` : ""}`));
    for (const r of reports.slice(0, 10)) {
      parts.push(para(`${esc(reasonLabel(r.reason))} · ${esc(r.kind)} · ${age(r.created_at, now)} ago`));
      text.push(`- Report: ${reasonLabel(r.reason)} (${r.kind}, ${age(r.created_at, now)} ago)`);
    }
    text.push(`Reports: ${site}/admin/reports`);
  }
  parts.push(button(`${site}/admin`, "Open the admin"));

  await sendEmail({
    to: process.env.DIGEST_EMAIL || sender.contact,
    subject: `Dibby: ${summary}`,
    html: renderEmail({ sender, title: "Waiting on you", preheader: summary, body: parts.join(""), footer: { reason: "You're getting this because you run Dibby's inbox. It only comes on days something's waiting." } }),
    text: text.join("\n"),
    idempotencyKey: `digest:${new Date(now).toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" })}`,
  });
  return { sent: true, ...counts };
}
