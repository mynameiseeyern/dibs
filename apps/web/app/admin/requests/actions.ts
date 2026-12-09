"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin-access";
import { consoleStore, isRequestStatus, REQUEST_STATUS_LABEL, type RequestStatus } from "@/lib/console-store";
import { inbox } from "@/lib/inbox";
import { setStatus } from "@/lib/inbox-ops";
import { createLinearIssue, linearKeyFrom } from "@/lib/linear";
import { siteUrl } from "@/lib/site";

async function gate() {
  if (!(await isAdmin())) throw new Error("Not allowed");
}

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

function refresh(requestId?: string | null, threadId?: string | null) {
  revalidatePath("/admin/requests");
  revalidatePath("/admin");
  if (requestId) revalidatePath(`/admin/requests/${requestId}`);
  if (threadId) revalidatePath(`/admin/inbox/${threadId}`);
}

/** A new request. With a thread id, that thread is the first one asking for it. */
export async function createRequest(form: FormData): Promise<void> {
  await gate();
  const threadId = text(form.get("thread_id"), 64) || null;
  let title = text(form.get("title"), 80);
  if (!title && threadId) title = (await inbox.getThread(threadId))?.title ?? "";
  if (!title) return;
  const r = await consoleStore.createRequest(title);
  if (threadId) await consoleStore.linkThread(threadId, r.id);
  refresh(r.id, threadId);
  if (form.get("go") === "1") redirect(`/admin/requests/${r.id}`);
}

/** Links a thread to a request (or unlinks it, with an empty request id). */
export async function linkThread(threadId: string, form: FormData): Promise<void> {
  await gate();
  const before = await consoleStore.threadRequest(threadId);
  const raw = text(form.get("request_id"), 64);
  if (raw === "new") {
    const fd = new FormData();
    fd.set("thread_id", threadId);
    return createRequest(fd);
  }
  const requestId = raw || null;
  if (requestId && !(await consoleStore.getRequest(requestId))) return;
  await consoleStore.linkThread(threadId, requestId);
  refresh(requestId, threadId);
  if (before) refresh(before);
}

export async function saveRequest(id: string, form: FormData): Promise<void> {
  await gate();
  const title = text(form.get("title"), 80);
  await consoleStore.updateRequest(id, { ...(title ? { title } : {}), notes: text(form.get("notes"), 4000) });
  refresh(id);
}

/** Planned and shipped can also move every thread asking for it, so those people hear about it. */
const THREAD_STATUS: Partial<Record<RequestStatus, "planned" | "fixed">> = { planned: "planned", building: "planned", shipped: "fixed" };

export async function moveRequest(id: string, form: FormData): Promise<void> {
  await gate();
  const to = form.get("status");
  if (!isRequestStatus(to)) return;
  const shippedIn = to === "shipped" ? text(form.get("shipped_in"), 120) || null : null;
  await consoleStore.updateRequest(id, { status: to, ...(to === "shipped" ? { shipped_in: shippedIn } : {}) });

  const threadTo = THREAD_STATUS[to];
  if (threadTo && form.get("tell") === "on") {
    const threads = await consoleStore.threadsFor(id);
    for (const t of threads) {
      // Don't move anyone backwards, or reopen something closed.
      if (t.status === "closed" || t.status === "fixed" || t.status === threadTo) continue;
      await setStatus(t.id, threadTo, threadTo === "fixed" ? shippedIn : null);
    }
    for (const t of threads) revalidatePath(`/admin/inbox/${t.id}`);
    revalidatePath("/admin/inbox");
  }
  refresh(id);
}

/** Makes a Linear issue for it in the Arvo team, with how many people asked and a link back. */
export async function makeLinearIssue(id: string): Promise<void> {
  await gate();
  const r = await consoleStore.getRequest(id);
  if (!r || r.linear_url) return;
  const threads = await consoleStore.threadsFor(id);
  const people = new Set(threads.map((t) => t.user_id)).size;
  const description = [
    r.notes || "",
    "",
    `**Asked for by ${people} ${people === 1 ? "person" : "people"}** in Updates and feedback (status: ${REQUEST_STATUS_LABEL[r.status]}).`,
    "",
    ...threads.map((t) => `- ${t.title}`),
    "",
    `[Open in the admin](${siteUrl().replace(/\/$/, "")}/admin/requests/${r.id})`,
  ]
    .join("\n")
    .trim();
  const issue = await createLinearIssue(r.title, description);
  await consoleStore.updateRequest(id, { linear_key: issue.key, linear_url: issue.url });
  refresh(id);
}

/** Links an issue that already exists, by pasting its URL. An empty URL unlinks it. */
export async function linkLinear(id: string, form: FormData): Promise<void> {
  await gate();
  const url = text(form.get("linear_url"), 300);
  if (url && !/^https:\/\/linear\.app\//.test(url)) return;
  await consoleStore.updateRequest(id, { linear_url: url || null, linear_key: url ? linearKeyFrom(url) : null });
  refresh(id);
}

/** Deletes the request. The threads stay, just unlinked. */
export async function deleteRequest(id: string): Promise<void> {
  await gate();
  await consoleStore.deleteRequest(id);
  refresh();
  redirect("/admin/requests");
}
