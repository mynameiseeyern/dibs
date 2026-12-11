"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseReleaseNote } from "@dibs/email";
import { isAdmin } from "@/lib/admin-access";
import { currentOrganiser } from "@/lib/auth";
import { consoleStore, type ReleaseInput } from "@/lib/console-store";
import { emailRelease, postRelease, ReleaseError, releaseId, testRelease } from "@/lib/releases";

async function gate() {
  if (!(await isAdmin())) throw new Error("Not allowed");
}

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

function refresh(id?: string) {
  revalidatePath("/admin/releases");
  revalidatePath("/admin");
  revalidatePath("/changelog");
  if (id) revalidatePath(`/admin/releases/${id}`);
}

/** Back to the release with a line to show at the top. */
function back(id: string, msg: string, kind: "ok" | "error" = "ok"): never {
  redirect(`/admin/releases/${id}?${kind}=${encodeURIComponent(msg)}`);
}

/**
 * Reads the form. If the body is a whole note file (starts with a --- header, like the ones in
 * release-notes/), its subject, preheader, date, email and thread fill in from the header.
 */
function fields(form: FormData): Omit<ReleaseInput, "id"> {
  const body = String(form.get("markdown") ?? "").replace(/\r\n/g, "\n");
  const flag = (name: string) => form.get(name) === "on";
  const base = {
    subject: text(form.get("subject"), 120),
    preheader: text(form.get("preheader"), 200),
    date: isDate(text(form.get("date"), 10)) ? text(form.get("date"), 10) : today(),
    markdown: body.trim().slice(0, 20000),
    email: flag("email"),
    thread: flag("thread"),
    changelog: flag("changelog"),
    app_version: /^\d+(\.\d+){0,3}$/.test(text(form.get("app_version"), 20)) ? text(form.get("app_version"), 20) : null,
  };
  if (body.trimStart().startsWith("---")) {
    try {
      const note = parseReleaseNote("pasted", body.trimStart());
      return { ...base, subject: note.subject, preheader: note.preheader, date: note.date, markdown: note.markdown, email: note.email, thread: note.thread, app_version: note.appVersion ?? base.app_version };
    } catch {
      // Not a full header: keep it as typed.
    }
  }
  return base;
}

export async function createRelease(form: FormData): Promise<void> {
  await gate();
  const f = fields(form);
  if (!f.subject) return;
  if (!f.email && !f.thread) f.thread = true;
  const base = releaseId(f.date, f.subject);
  let id = base;
  for (let n = 2; !(await consoleStore.createRelease({ ...f, id })); n++) id = `${base}-${n}`;
  refresh(id);
  redirect(`/admin/releases/${id}`);
}

export async function saveRelease(id: string, form: FormData): Promise<void> {
  await gate();
  const r = await consoleStore.getRelease(id);
  if (!r) return;
  const f = fields(form);
  if (!f.subject) back(id, "It needs a subject.", "error");
  if (!f.email && !f.thread) back(id, "Pick at least one of In the app or Email, or it goes nowhere.", "error");
  await consoleStore.updateRelease(id, f);
  if (r.posted_at) await consoleStore.syncPostedUpdate(id, f.subject, f.markdown, f.app_version ?? null);
  refresh(id);
  back(id, r.posted_at ? "Saved. The post in the app is updated too." : "Saved.");
}

export async function postToApp(id: string): Promise<void> {
  await gate();
  const r = await consoleStore.getRelease(id);
  if (!r) return;
  try {
    await postRelease(r);
  } catch (e) {
    if (e instanceof ReleaseError) back(id, e.message, "error");
    throw e;
  }
  refresh(id);
  back(id, "Posted to Updates. Everyone with an account sees the dot.");
}

export async function sendTest(id: string): Promise<void> {
  await gate();
  const r = await consoleStore.getRelease(id);
  const me = await currentOrganiser();
  if (!r || !me?.email) return;
  try {
    await testRelease(r, me.email);
  } catch (e) {
    back(id, e instanceof Error ? e.message : "Couldn't send the test.", "error");
  }
  back(id, `Test sent to ${me.email}.`);
}

export async function sendEmail(id: string): Promise<void> {
  await gate();
  const r = await consoleStore.getRelease(id);
  if (!r) return;
  let res: Awaited<ReturnType<typeof emailRelease>>;
  try {
    res = await emailRelease(r);
  } catch (e) {
    if (e instanceof ReleaseError) back(id, e.message, "error");
    throw e;
  }
  refresh(id);
  if (res.left > 0) back(id, `Sent to ${res.sent}. ${res.left} still to go${res.failed ? ` (${res.failed} failed)` : ""}: press Email again.`, res.failed ? "error" : "ok");
  back(id, res.sent ? `Emailed to ${res.sent} ${res.sent === 1 ? "person" : "people"}.` : "Everyone on the list already has it.");
}

/** Only drafts can go. Once it's out, untick Changelog instead. */
export async function deleteRelease(id: string): Promise<void> {
  await gate();
  const r = await consoleStore.getRelease(id);
  if (!r) return;
  if (r.posted_at || r.emailed_at) back(id, "It's already out, so it stays. Untick Changelog to hide it there.", "error");
  await consoleStore.deleteRelease(id);
  refresh();
  redirect("/admin/releases");
}
