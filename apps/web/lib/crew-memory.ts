import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  cleanFood,
  FOOD_DISLIKES,
  FOOD_LIKES,
  learn,
  memoryBrief,
  tallyFood,
  type CrewMemory,
  type FoodPicks,
  type PastPlan,
} from "@dibs/shared/crew-memory";
import { crews } from "./crews";
import { store } from "./store";

/**
 * Crew memory (ARV-100, migration 0040): the "What Dibby knows" page and the lines Dibby reads on
 * crew plans. Learned facts come from the crew's own plans every time; only removals are stored.
 * Food picks are each member's own, tied to their membership (gone when they leave). Callers check
 * the person's in the crew: the service key skips row-level security.
 */

interface MemoryStore {
  pastPlans(crewId: string): Promise<PastPlan[]>;
  hidden(crewId: string): Promise<Set<string>>;
  hide(crewId: string, key: string, by: string): Promise<void>;
  unhide(crewId: string, key: string): Promise<void>;
  food(crewId: string): Promise<{ user_id: string; likes: string[]; dislikes: string[] }[]>;
  setFood(crewId: string, userId: string, picks: FoodPicks): Promise<void>;
}

const PLAN_COLS = "area, venue_name, venue_place_id, venue_address, starts_at, status";
const MAX_PLANS = 80;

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

const supabaseMemory: MemoryStore = {
  async pastPlans(crewId) {
    return must(
      await admin().from("plans").select(PLAN_COLS).eq("crew_id", crewId).neq("status", "cancelled").not("starts_at", "is", null).order("starts_at", { ascending: false }).limit(MAX_PLANS),
    ) as PastPlan[];
  },
  async hidden(crewId) {
    return new Set((must(await admin().from("crew_memory_hidden").select("key").eq("crew_id", crewId)) as { key: string }[]).map((r) => r.key));
  },
  async hide(crewId, key, by) {
    must(await admin().from("crew_memory_hidden").upsert({ crew_id: crewId, key, hidden_by: by }, { onConflict: "crew_id,key" }));
  },
  async unhide(crewId, key) {
    must(await admin().from("crew_memory_hidden").delete().eq("crew_id", crewId).eq("key", key));
  },
  async food(crewId) {
    return must(await admin().from("crew_food_prefs").select("user_id, likes, dislikes").eq("crew_id", crewId)) as { user_id: string; likes: string[]; dislikes: string[] }[];
  },
  async setFood(crewId, userId, { likes, dislikes }) {
    if (!likes.length && !dislikes.length) {
      must(await admin().from("crew_food_prefs").delete().eq("crew_id", crewId).eq("user_id", userId));
      return;
    }
    must(await admin().from("crew_food_prefs").upsert({ crew_id: crewId, user_id: userId, likes, dislikes, updated_at: new Date().toISOString() }, { onConflict: "crew_id,user_id" }));
  },
};

const g = globalThis as unknown as { __dibsCrewMemory?: { hidden: Map<string, Set<string>>; food: Map<string, Map<string, FoodPicks>> } };
const mem = (g.__dibsCrewMemory ??= { hidden: new Map(), food: new Map() });
const memoryMemory: MemoryStore = {
  async pastPlans(crewId) {
    const plans = await Promise.all((await crews.crewPlanIds(crewId)).map((id) => store.getPlanById(id)));
    return plans.filter((p): p is NonNullable<typeof p> => !!p).slice(0, MAX_PLANS);
  },
  async hidden(crewId) {
    return new Set(mem.hidden.get(crewId) ?? []);
  },
  async hide(crewId, key) {
    mem.hidden.set(crewId, (mem.hidden.get(crewId) ?? new Set()).add(key));
  },
  async unhide(crewId, key) {
    mem.hidden.get(crewId)?.delete(key);
  },
  async food(crewId) {
    // Same as the cascade in Supabase: only people still in the crew.
    const members = new Set((await crews.listMembers(crewId)).map((m) => m.user_id));
    const rows = mem.food.get(crewId) ?? new Map();
    for (const id of rows.keys()) if (!members.has(id)) rows.delete(id);
    return [...rows].map(([user_id, p]) => ({ user_id, ...p }));
  },
  async setFood(crewId, userId, picks) {
    const rows = mem.food.get(crewId) ?? new Map<string, FoodPicks>();
    if (!picks.likes.length && !picks.dislikes.length) rows.delete(userId);
    else rows.set(userId, picks);
    mem.food.set(crewId, rows);
  },
};

const memory: MemoryStore = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseMemory : memoryMemory;

export class MemoryError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

async function mustBeIn(crewId: string, userId: string) {
  if (!(await crews.roleIn(crewId, userId))) throw new MemoryError("Couldn't find that crew.", 404);
}

/** The "What Dibby knows" page, for someone in the crew. */
export async function crewMemory(crewId: string, userId: string, now = Date.now()): Promise<CrewMemory> {
  await mustBeIn(crewId, userId);
  const [plans, hidden, food] = await Promise.all([memory.pastPlans(crewId), memory.hidden(crewId), memory.food(crewId)]);
  const all = learn(plans, now);
  const mine = food.find((f) => f.user_id === userId);
  return {
    learned: all.filter((l) => !hidden.has(l.key)),
    removed: all.filter((l) => hidden.has(l.key)),
    mine: { likes: mine?.likes ?? [], dislikes: mine?.dislikes ?? [] },
    crew: { likes: tallyFood(food.map((f) => f.likes)), dislikes: tallyFood(food.map((f) => f.dislikes)) },
    options: { likes: [...FOOD_LIKES], dislikes: [...FOOD_DISLIKES] },
  };
}

/** Anyone in the crew removes a learned fact, or brings one back. */
export async function changeMemory(crewId: string, userId: string, action: "remove" | "restore", key: string): Promise<CrewMemory> {
  await mustBeIn(crewId, userId);
  if (!/^(area|place|time):.{1,190}$/.test(key)) throw new MemoryError("That's not something Dibby knows.");
  if (action === "remove") await memory.hide(crewId, key, userId);
  else await memory.unhide(crewId, key);
  return crewMemory(crewId, userId);
}

/** Your own food picks for this crew. Only from the fixed lists. */
export async function setFoodPicks(crewId: string, userId: string, raw: { likes?: unknown; dislikes?: unknown }): Promise<CrewMemory> {
  await mustBeIn(crewId, userId);
  await memory.setFood(crewId, userId, { likes: cleanFood(raw.likes, FOOD_LIKES), dislikes: cleanFood(raw.dislikes, FOOD_DISLIKES) });
  return crewMemory(crewId, userId);
}

/** What Dibby reads for a crew plan, or null when it knows nothing yet. Never fails the ask. */
export async function crewBrief(crewId: string | null, now = Date.now()): Promise<string | null> {
  if (!crewId) return null;
  try {
    const [plans, hidden, food] = await Promise.all([memory.pastPlans(crewId), memory.hidden(crewId), memory.food(crewId)]);
    return memoryBrief(learn(plans, now, hidden), tallyFood(food.map((f) => f.likes)), tallyFood(food.map((f) => f.dislikes)));
  } catch (e) {
    console.error("[crew memory]", e);
    return null;
  }
}
