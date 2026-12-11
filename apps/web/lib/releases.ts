import "server-only";
import { createClient } from "@supabase/supabase-js";
import { BETA_LIST, emailConfig, listLinks, renderReleaseNote, sendEmail, senderFromEnv, type ReleaseNote } from "@dibs/email";
import { consoleStore, type ReleaseRow } from "./console-store";
import { inbox } from "./inbox";
import { siteUrl } from "./site";

/**
 * Releases written in /admin/releases: the same release notes `pnpm release-notes` sends from
 * files, kept in the database instead so they can be written, posted and emailed from the admin.
 * The note id is shared with inbox_updates and release_note_sends, so whichever way a note goes
 * out, it's only ever posted once and each person only ever gets one email.
 */

export class ReleaseError extends Error {}

/** 2026-12-12 + "Crews are here!" → 2026-12-12-crews-are-here */
export function releaseId(date: string, subject: string): string {
  const slug = subject
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  return `${date}-${slug || "update"}`;
}

export function toNote(r: ReleaseRow): ReleaseNote {
  return { id: r.id, subject: r.subject, preheader: r.preheader, date: r.date, markdown: r.markdown, email: r.email, thread: r.thread };
}

const site = () => siteUrl().replace(/\/$/, "");

/** The email exactly as a subscriber gets it, with their own unsubscribe links. */
function emailFor(r: ReleaseRow, to: string, token: string, subjectPrefix = "") {
  const sender = senderFromEnv(site());
  const links = listLinks(site(), token);
  const { html, text } = renderReleaseNote(toNote(r), sender, links);
  return {
    to,
    subject: subjectPrefix + r.subject,
    html,
    text,
    headers: {
      "List-Unsubscribe": `<${links.oneClickUrl}>, <mailto:${sender.contact}?subject=unsubscribe>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

/** For the preview frame in /admin/releases/[id]. */
export function previewHtml(r: ReleaseRow): string {
  return emailFor(r, "preview@example.com", "preview-token").html;
}

/** Posts it to everyone's Updates in the app (the unread dot, no push). Only ever once. */
export async function postRelease(r: ReleaseRow): Promise<void> {
  if (!r.thread) throw new ReleaseError("This one is set to email only. Tick “In the app” first.");
  if (!r.markdown.trim()) throw new ReleaseError("Write something first.");
  await inbox.postUpdate({ note_id: r.id, title: r.subject, markdown: r.markdown, ...(r.app_version ? { app_version: r.app_version } : {}) });
  if (!r.posted_at) await consoleStore.updateRelease(r.id, { posted_at: new Date().toISOString() });
}

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new ReleaseError("Emailing needs Supabase set up (the list lives there).");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function needSending() {
  if (!emailConfig().ready) throw new ReleaseError("Set RESEND_API_KEY and EMAIL_FROM on Vercel to send email.");
}

/** One copy to you, subject starting [Test]. Its unsubscribe link does nothing. */
export async function testRelease(r: ReleaseRow, to: string): Promise<void> {
  needSending();
  await sendEmail(emailFor(r, to, "test-token", "[Test] "));
}

export interface ListCount {
  subscribed: number;
  sent: number;
}

/** How many are on the beta list, and how many already have this note. */
export async function listCount(id: string): Promise<ListCount | null> {
  try {
    const client = db();
    const [subs, sent] = await Promise.all([
      client.from("mailing_list").select("email", { count: "exact", head: true }).eq("list", BETA_LIST).is("unsubscribed_at", null),
      client.from("release_note_sends").select("email", { count: "exact", head: true }).eq("note_id", id),
    ]);
    return { subscribed: subs.count ?? 0, sent: sent.count ?? 0 };
  } catch {
    return null;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Emails everyone on the beta list who hasn't had this note. Stops after `budgetMs` so it fits
 * in one request; press Send again for the rest. Safe to repeat: who got it is recorded, and
 * Resend's idempotency key stops a double send on a retry.
 */
export async function emailRelease(r: ReleaseRow, budgetMs = 45_000): Promise<{ sent: number; failed: number; left: number }> {
  if (!r.email) throw new ReleaseError("This one is set to app only. Tick “Email” first.");
  if (!r.markdown.trim()) throw new ReleaseError("Write something first.");
  needSending();
  const client = db();
  const { data: subs, error } = await client.from("mailing_list").select("email, token").eq("list", BETA_LIST).is("unsubscribed_at", null);
  if (error) throw new Error(error.message);
  const { data: had, error: hadErr } = await client.from("release_note_sends").select("email").eq("note_id", r.id);
  if (hadErr) throw new Error(hadErr.message);
  const done = new Set((had ?? []).map((x) => x.email as string));
  const todo = (subs ?? []).filter((s) => !done.has(s.email));

  const stopAt = Date.now() + budgetMs;
  let sent = 0;
  let failed = 0;
  let i = 0;
  for (; i < todo.length && Date.now() < stopAt; i++) {
    const s = todo[i]!;
    for (let attempt = 1; ; attempt++) {
      try {
        const { id } = await sendEmail({ ...emailFor(r, s.email, s.token), idempotencyKey: `${r.id}:${s.email}` });
        await client.from("release_note_sends").insert({ note_id: r.id, email: s.email, provider_id: id });
        sent++;
        break;
      } catch (e) {
        if ((e as { status?: number }).status === 429 && attempt < 4) {
          await sleep(1000 * attempt);
          continue;
        }
        failed++;
        break;
      }
    }
    // Resend allows a few requests a second; stay well under it.
    await sleep(350);
  }
  const left = todo.length - i + failed;
  if (left === 0 && !r.emailed_at) await consoleStore.updateRelease(r.id, { emailed_at: new Date().toISOString() });
  return { sent, failed, left };
}
