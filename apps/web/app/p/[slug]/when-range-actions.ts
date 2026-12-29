"use server";

import { renamed } from "@dibs/shared/plan-name";
import { revalidatePath } from "next/cache";
import { logLine } from "@dibs/shared/ask-dibby";
import { withBy } from "@/lib/dibby-card";
import { READ_ONLY_NOTE, planAccess } from "@dibs/shared/plans";
import { startOnDay, sydneyDate } from "@dibs/shared/when";
import { checkRange, rangeDays } from "@dibs/shared/when-range";
import { store } from "@/lib/store";
import { formatDay, formatWhen, isoToLocal, localToIso } from "@/lib/time";
import { loadPlan } from "@/lib/viewer";
import { whenRanges } from "@/lib/when-range";

/**
 * "Which day works?" over a date range (ARV-87). The host puts up a range instead of a few days;
 * people going (and hosts) cross out the days they can't make; the host goes with a day. Same
 * rules as the days poll in actions.ts: open while voting or locked, and only people who can take
 * part answer. A plan has days up or a range, never both.
 */

type Result = { error?: string };
const pollOpen = (status: string) => status === "voting" || status === "locked";
const today = () => sydneyDate(new Date());
const firstName = (name: string) => name.split(" ")[0];

function refresh(slug: string) {
  revalidatePath(`/p/${slug}`);
  revalidatePath(`/p/${slug}/chat`);
}

function cantAnswer(view: NonNullable<Awaited<ReturnType<typeof loadPlan>>>): string | null {
  if (!view.me) return "Join the plan first.";
  const a = planAccess(view.me);
  if (a.level === "full") return null;
  return a.level === "hidden" ? "You're down as can't go. Tap I'm in to take part." : READ_ONLY_NOTE[a.why];
}

/** The host puts up a range. Not while days are up: take those off first. */
export async function startRange(slug: string, first: string, last: string): Promise<Result> {
  const view = await loadPlan(slug);
  if (!view?.isHost || !pollOpen(view.plan.status)) return { error: "Only hosts can ask which day works." };
  const from = String(first ?? "").slice(0, 10);
  const to = String(last ?? "").slice(0, 10);
  const no = checkRange(from, to, today());
  if (no) return { error: no };
  if ((await store.listTimes(view.plan.id)).length) return { error: "There are days up already. Take them off to ask about a range instead." };
  const had = await whenRanges.get(view.plan.id);
  await whenRanges.set(view.plan.id, from, to);
  if (!had) {
    await store.addMessage({
      planId: view.plan.id,
      memberId: null,
      kind: "system",
      body: `${firstName(view.me!.display_name)} wants to know which day works. Cross out the days you can't make.`,
    });
  }
  refresh(slug);
  return {};
}

/** The host takes the range down, and everyone's answers with it. */
export async function endRange(slug: string): Promise<Result> {
  const view = await loadPlan(slug);
  if (!view?.isHost || !pollOpen(view.plan.status)) return { error: "Only hosts can do that." };
  await whenRanges.clear(view.plan.id);
  refresh(slug);
  return {};
}

/** Cross out a day you can't make, or put it back. */
export async function crossDay(slug: string, day: string): Promise<Result> {
  const view = await loadPlan(slug);
  if (!view?.me || !pollOpen(view.plan.status)) return { error: "This plan's not taking answers any more." };
  const no = cantAnswer(view);
  if (no) return { error: no };
  const range = await whenRanges.get(view.plan.id);
  const ymd = String(day ?? "").slice(0, 10);
  if (!range || !rangeDays(range.first_day, range.last_day).includes(ymd)) return { error: "That day's not on the list any more." };
  if (ymd < today()) return { error: "That day's already been." };
  await whenRanges.toggle(view.plan.id, view.me.id, ymd);
  refresh(slug);
  return {};
}

/** "Any day works for me": answered, nothing crossed out. */
export async function anyDay(slug: string): Promise<Result> {
  const view = await loadPlan(slug);
  if (!view?.me || !pollOpen(view.plan.status)) return { error: "This plan's not taking answers any more." };
  const no = cantAnswer(view);
  if (no) return { error: no };
  if (!(await whenRanges.get(view.plan.id))) return { error: "The host's taken the question down." };
  await whenRanges.clearMine(view.plan.id, view.me.id);
  refresh(slug);
  return {};
}

/**
 * The host goes with a day from the range: with the time they pick (or the plan's own time) it
 * becomes the plan's start, and the range comes down. Never makes up a time.
 */
export async function goWithDay(slug: string, day: string, time?: string | null, asked = false): Promise<Result & { label?: string }> {
  const view = await loadPlan(slug);
  if (!view?.isHost || !pollOpen(view.plan.status)) return { error: "Only hosts can set the day." };
  const range = await whenRanges.get(view.plan.id);
  const ymd = String(day ?? "").slice(0, 10);
  if (!range || !rangeDays(range.first_day, range.last_day).includes(ymd)) return { error: "That day's not on the list. Pick another." };
  const planTime = view.plan.starts_at ? isoToLocal(view.plan.starts_at).slice(11, 16) : null;
  const local = startOnDay(`${ymd}T00:00`, time ? String(time).slice(0, 5) : null, planTime);
  const startsAt = local ? localToIso(local) : null;
  if (!startsAt) return { error: "Pick a time too." };
  if (Date.parse(startsAt) <= Date.now()) return { error: "That time's already been. Pick a later one." };
  const label = formatWhen(startsAt) ?? "";
  await store.updatePlan(view.plan.id, { starts_at: startsAt, ...renamed(view.plan, { starts_at: startsAt }), version: view.plan.version + 1, updated_note: `It's ${label}.` });
  await whenRanges.clear(view.plan.id);
  // From Ask Dibby (ARV-169): Dibby logs it, with who asked, so it shows in what Dibby did.
  if (asked) await store.addMessage({ planId: view.plan.id, memberId: null, kind: "dibby", body: logLine({ kind: "day", label: formatDay(startsAt) ?? label }, view.me!.display_name), template: withBy({ k: "ask" }, view.me!.id) });
  else await store.addMessage({ planId: view.plan.id, memberId: null, kind: "system", body: `${firstName(view.me!.display_name)} picked the day: ${label}.` });
  refresh(slug);
  revalidatePath(`/p/${slug}/manage`);
  return { label };
}
