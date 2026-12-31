import "server-only";
import { renamed } from "@dibs/shared/plan-name";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { crewPermissions } from "@dibs/shared/crews";
import { dueForNext, nextLocal, repeatLabel, type RepeatEvery, type RepeatMode } from "@dibs/shared/repeats";
import type { Plan } from "@dibs/shared/types";
import { crews } from "./crews";
import { pushToUsers } from "./push";
import { report } from "./report";
import { store } from "./store";
import { formatWhen, isoToLocal, localToIso } from "./time";

/**
 * Recurring crew plans (ARV-99, migration 0039). The organiser of a crew plan with a time turns on
 * Repeat; once the current one's started, the daily job (/api/cron/repeats) makes the next, copied
 * from the latest: same spot, or a fresh vote on last time's places. Its own store, Supabase or in
 * memory, so lib/store and lib/crews stay as they are.
 */

export interface Repeat {
  id: string;
  crew_id: string;
  organiser_id: string;
  mode: RepeatMode;
  every: RepeatEvery;
  last_plan_id: string | null;
  current_start: string;
  active: boolean;
}

interface RepeatStore {
  forPlan(planId: string): Promise<Repeat | null>;
  create(r: Omit<Repeat, "id" | "active">, planId: string): Promise<Repeat>;
  update(id: string, patch: Partial<Pick<Repeat, "mode" | "every" | "last_plan_id" | "current_start" | "active">>): Promise<void>;
  link(repeatId: string, planId: string): Promise<void>;
  due(nowIso: string): Promise<Repeat[]>;
}

let client: SupabaseClient | null = null;
function admin(): SupabaseClient {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}
const COLS = "id, crew_id, organiser_id, mode, every, last_plan_id, current_start, active";

const supabaseRepeats: RepeatStore = {
  async forPlan(planId) {
    const link = must(await admin().from("crew_repeat_plans").select("repeat_id").eq("plan_id", planId).maybeSingle()) as { repeat_id: string } | null;
    if (!link) return null;
    return must(await admin().from("crew_repeats").select(COLS).eq("id", link.repeat_id).maybeSingle()) as Repeat | null;
  },
  async create(r, planId) {
    const row = must(await admin().from("crew_repeats").insert(r).select(COLS).single()) as Repeat;
    must(await admin().from("crew_repeat_plans").upsert({ plan_id: planId, repeat_id: row.id }));
    return row;
  },
  async update(id, patch) {
    must(await admin().from("crew_repeats").update(patch).eq("id", id));
  },
  async link(repeatId, planId) {
    must(await admin().from("crew_repeat_plans").upsert({ plan_id: planId, repeat_id: repeatId }));
  },
  async due(nowIso) {
    return must(await admin().from("crew_repeats").select(COLS).eq("active", true).lte("current_start", nowIso).limit(200)) as Repeat[];
  },
};

const g = globalThis as unknown as { __dibsRepeats?: { repeats: Map<string, Repeat>; links: Map<string, string> } };
const mem = (g.__dibsRepeats ??= { repeats: new Map(), links: new Map() });
const memoryRepeats: RepeatStore = {
  async forPlan(planId) {
    const id = mem.links.get(planId);
    return id ? { ...mem.repeats.get(id)! } : null;
  },
  async create(r, planId) {
    const row: Repeat = { ...r, id: crypto.randomUUID(), active: true };
    mem.repeats.set(row.id, row);
    mem.links.set(planId, row.id);
    return { ...row };
  },
  async update(id, patch) {
    const r = mem.repeats.get(id);
    if (r) Object.assign(r, patch);
  },
  async link(repeatId, planId) {
    mem.links.set(planId, repeatId);
  },
  async due(nowIso) {
    return [...mem.repeats.values()].filter((r) => r.active && r.current_start <= nowIso).map((r) => ({ ...r }));
  },
};

export const repeats: RepeatStore = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseRepeats : memoryRepeats;

export class RepeatError extends Error {}

/** Why this plan can't repeat, or null if it can. Only its organiser, only crew plans with a time. */
export async function cantRepeat(plan: Plan, userId: string): Promise<string | null> {
  if (plan.organiser_id !== userId) return "Only the organiser can make it repeat.";
  const crew = await crews.planCrew(plan);
  if (!crew.crewId) return "Only crew plans can repeat. Put it in a crew first.";
  if (!crewPermissions(await crews.roleIn(crew.crewId, userId)).makePlan) return "You're not in that crew any more.";
  if (!plan.starts_at) return "Pick a day and time first, so it knows when the next one is.";
  if (plan.status === "cancelled") return "It's called off.";
  return null;
}

/** Turn repeating on (or change how), or off with mode null. */
export async function setRepeat(plan: Plan, userId: string, mode: RepeatMode | null, every: RepeatEvery): Promise<Repeat | null> {
  const existing = await repeats.forPlan(plan.id);
  if (!mode) {
    if (existing) await repeats.update(existing.id, { active: false });
    return null;
  }
  const no = await cantRepeat(plan, userId);
  if (no) throw new RepeatError(no);
  const crew = await crews.planCrew(plan);
  if (existing) {
    await repeats.update(existing.id, { mode, every, active: true });
    return { ...existing, mode, every, active: true };
  }
  const r = await repeats.create({ crew_id: crew.crewId!, organiser_id: userId, mode, every, last_plan_id: plan.id, current_start: plan.starts_at! }, plan.id);
  await store.addMessage({ planId: plan.id, memberId: null, kind: "system", body: `This one repeats: ${repeatLabel(mode, every).toLowerCase()}. Dibby makes the next one once this one starts.` });
  return r;
}

/**
 * Makes the next plan in a repeat, copied from the latest: the same name, time of day, area,
 * extras and spots. "same" keeps the place; "vote" puts last time's places up for a vote. The
 * crew hears about it like any new crew plan. Stops the repeat if the organiser's left the crew.
 */
export async function makeNext(r: Repeat, now = Date.now()): Promise<string | null> {
  if (!dueForNext(r.current_start, now)) return null;
  const role = await crews.roleIn(r.crew_id, r.organiser_id);
  const crew = await crews.getCrew(r.crew_id);
  const last = r.last_plan_id ? await store.getPlanById(r.last_plan_id) : null;
  if (!role || !crew || !last) {
    await repeats.update(r.id, { active: false });
    return null;
  }
  // Catch up if the job missed some (never makes one in the past).
  let local = nextLocal(isoToLocal(r.current_start), r.every);
  while (Date.parse(localToIso(local)!) <= now) local = nextLocal(local, r.every);
  const startsAt = localToIso(local)!;

  // Their name as it was on the last one, if their profile's gone missing.
  const profile = await store.getProfile(r.organiser_id);
  const organiserName = profile
    ? `${profile.first_name} ${profile.last_name}`.trim()
    : ((await store.listMembers(last.id)).find((m) => m.user_id === r.organiser_id)?.display_name ?? "Organiser");
  const options = r.mode === "vote" ? await store.listOptions(last.id) : [];
  const keepPlace = r.mode === "same" && last.venue_name;
  const plan = await store.createPlan({
    organiserUserId: r.organiser_id,
    organiserName,
    category: last.category,
    description: last.description,
    extrasOff: last.extras_off,
    // A made-up name with last time's place in it loses the place when that's back up for a vote.
    title: renamed(last, { venue_name: keepPlace ? last.venue_name : null, starts_at: startsAt }).title ?? last.title,
    area: keepPlace ? null : last.area,
    startsAt,
    durationMins: last.duration_mins,
    vibe: last.vibe,
    plusOnes: last.plus_ones,
    venue: keepPlace ? { placeId: last.venue_place_id, name: last.venue_name!, address: last.venue_address } : null,
  });
  const lastCrew = await crews.planCrew(last);
  await crews.setPlanCrew(plan.id, { crewId: r.crew_id, visibility: lastCrew.visibility });
  if (last.scene) await store.updatePlan(plan.id, { scene: last.scene });
  if (last.capacity) await store.updatePlan(plan.id, { capacity: last.capacity });

  if (r.mode === "vote") {
    // Last time's places (and where they ended up) go up for a vote, closing a day before.
    const seen = new Set<string>();
    const places = [
      ...(last.venue_name ? [{ label: last.venue_name, placeId: last.venue_place_id, note: last.venue_address }] : []),
      ...options.map((o) => ({ label: o.label, placeId: o.place_id, note: o.note })),
    ].filter((p) => {
      const key = p.placeId ?? p.label.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    for (const p of places.slice(0, 8)) await store.addOption({ planId: plan.id, label: p.label, placeId: p.placeId, note: p.note });
    const deadline = Math.max(now + 6 * 3600_000, Date.parse(startsAt) - 24 * 3600_000);
    await store.updatePlan(plan.id, { vote_deadline: new Date(deadline).toISOString() });
  }
  await store.addMessage({
    planId: plan.id,
    memberId: null,
    kind: "dibby",
    body: r.mode === "vote" ? `On again! Same time, fresh vote: last time's spots are up. Vote's open till the day before.` : `On again! Same time, same spot. Say if you're in.`,
  });
  await store.addMessage({ planId: plan.id, memberId: null, kind: "system", body: `This one repeats: ${repeatLabel(r.mode, r.every).toLowerCase()}.` });
  await repeats.link(r.id, plan.id);
  await repeats.update(r.id, { last_plan_id: plan.id, current_start: startsAt });

  const others = (await crews.listMembers(r.crew_id)).filter((m) => !m.muted).map((m) => m.user_id);
  pushToUsers(store, others, { title: `${crew.emoji} ${crew.name}`, body: `${plan.title} is on again: ${formatWhen(startsAt)}`, url: `/p/${plan.slug}` });
  return plan.slug;
}

/** The daily job: makes the next plan for every repeat that's due. */
export async function runRepeats(now = Date.now()): Promise<{ made: string[]; failed: number }> {
  const made: string[] = [];
  let failed = 0;
  for (const r of await repeats.due(new Date(now).toISOString())) {
    try {
      const slug = await makeNext(r, now);
      if (slug) made.push(slug);
    } catch (e) {
      failed++;
      report("repeat", e);
    }
  }
  return { made, failed };
}
