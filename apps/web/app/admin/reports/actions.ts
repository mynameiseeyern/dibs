"use server";

import { revalidatePath } from "next/cache";
import { BLOCK_NOTE, accountId, removalNotice, reporterNotice, type ReportOutcome } from "@dibs/shared/moderation";
import { isAdmin } from "@/lib/admin-access";
import { teamNotice } from "@/lib/inbox-ops";
import { store, type Report } from "@/lib/store";

async function gate() {
  if (!(await isAdmin())) throw new Error("Not allowed");
}

/** Takes down what was reported. For a plan, that's calling it off. */
async function takeDown(id: string) {
  const r = await store.getReport(id);
  if (!r?.plan_id) return r;
  if (r.kind === "message" && r.target_id) await store.deleteMessage(r.plan_id, r.target_id);
  if (r.kind === "photo" && r.target_id) await store.removePhoto(r.plan_id, r.target_id);
  if (r.kind === "plan") await store.updatePlan(r.plan_id, { status: "cancelled" });
  return r;
}

/**
 * Tells both sides what was decided (EU DSA Arts 16(5) and 17): the poster why it came down and
 * how to push back, the reporter what happened. Accounts only, through their Updates inbox.
 * Never blocks the decision itself: if a note fails, the report is still resolved.
 */
async function tellPeople(r: Report | null, outcome: ReportOutcome) {
  if (!r) return;
  const plan = r.plan_id ? await store.getPlanById(r.plan_id).catch(() => null) : null;
  const sends: Promise<void>[] = [];
  const poster = accountId(r.target_person);
  const removed = removalNotice(r, outcome, plan?.title);
  if (poster && removed) sends.push(teamNotice(poster, removed));
  const reporter = accountId(r.reporter);
  if (reporter && reporter !== poster && r.note !== BLOCK_NOTE) sends.push(teamNotice(reporter, reporterNotice(r, outcome, plan?.title)));
  const results = await Promise.allSettled(sends);
  for (const x of results) if (x.status === "rejected") console.error("[reports] notice", x.reason);
}

export async function removeContent(id: string) {
  await gate();
  const r = await takeDown(id);
  await store.resolveReport(id, "actioned");
  await tellPeople(r, "removed");
  revalidatePath("/admin/reports");
}

/** Content gone and the person off the service: Apple's "removing the content and ejecting the user". */
export async function removeAndBan(id: string) {
  await gate();
  const r = await takeDown(id);
  if (r?.target_person) {
    await store.addBan(r.target_person, null);
    if (r.plan_id) {
      const members = await store.listMembers(r.plan_id);
      const them = members.find((m) => (r.target_person === `u:${m.user_id}` || r.target_person === `g:${m.guest_id}`) && m.role !== "organiser");
      if (them) {
        await store.deleteMessagesBy(them.id);
        await store.ejectMember(them.id);
      }
    }
  }
  await store.resolveReport(id, "actioned");
  await tellPeople(r, r?.target_person ? "removed_and_banned" : "removed");
  revalidatePath("/admin/reports");
}

export async function dismiss(id: string) {
  await gate();
  await store.resolveReport(id, "dismissed");
  await tellPeople(await store.getReport(id), "dismissed");
  revalidatePath("/admin/reports");
}
