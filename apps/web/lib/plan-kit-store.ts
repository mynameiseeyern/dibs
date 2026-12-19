import "server-only";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { EMPTY_KIT_STATE, isKitFeature, isKitField, kitStateFor, type BringItemRow, type KitDetails, type PlanKitState } from "@dibs/shared/plan-kits";
import { report } from "./report";

/**
 * Plan kit data (P-ARV-7): the features a plan has on, its private note, its kit fields, and its bring
 * list. Its own tables (migration 0046), kept off the plans row so the private note never travels with a
 * plan. Supabase with the service key when it's set up, in memory otherwise, like lib/store.
 * The service key skips row-level security: callers check the rules in @dibs/shared/plan-kits first.
 * Reads fail soft (nothing on) so plans keep working if the migration isn't applied yet.
 */
export interface PlanKitStore {
  get(planId: string): Promise<PlanKitState>;
  /** Writes the whole state for a plan (it's small). */
  set(planId: string, state: PlanKitState): Promise<void>;
  listItems(planId: string): Promise<BringItemRow[]>;
  addItem(planId: string, label: string): Promise<BringItemRow>;
  removeItem(planId: string, itemId: string): Promise<void>;
  /** Null drops the claim. */
  claimItem(planId: string, itemId: string, memberId: string | null): Promise<void>;
  /** Claims by someone taken off the plan or merged away. */
  dropClaims(planId: string, memberId: string): Promise<void>;
}

const tidy = (row: Partial<PlanKitState> | null | undefined): PlanKitState => {
  if (!row) return { ...EMPTY_KIT_STATE, details: {} };
  const details: KitDetails = {};
  for (const [k, v] of Object.entries((row.details ?? {}) as Record<string, unknown>)) if (isKitField(k) && typeof v === "string" && v) details[k] = v;
  return { features_on: (row.features_on ?? []).filter(isKitFeature), private_note: row.private_note ?? null, details };
};

// ---------- Supabase ----------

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

const supabaseKits: PlanKitStore = {
  async get(planId) {
    const res = await admin().from("plan_kits").select("features_on, private_note, details").eq("plan_id", planId).maybeSingle();
    if (res.error) {
      report("plan kit read", new Error(res.error.message));
      return tidy(null);
    }
    return tidy(res.data as Partial<PlanKitState> | null);
  },
  async set(planId, s) {
    must(await admin().from("plan_kits").upsert({ plan_id: planId, features_on: s.features_on, private_note: s.private_note, details: s.details, updated_at: new Date().toISOString() }));
  },
  async listItems(planId) {
    const res = await admin().from("bring_items").select("*").eq("plan_id", planId).order("created_at");
    if (res.error) {
      report("bring list read", new Error(res.error.message));
      return [];
    }
    return res.data as BringItemRow[];
  },
  async addItem(planId, label) {
    return must(await admin().from("bring_items").insert({ plan_id: planId, label }).select("*").single()) as BringItemRow;
  },
  async removeItem(planId, itemId) {
    must(await admin().from("bring_items").delete().eq("plan_id", planId).eq("id", itemId));
  },
  async claimItem(planId, itemId, memberId) {
    must(await admin().from("bring_items").update({ claimed_by: memberId }).eq("plan_id", planId).eq("id", itemId));
  },
  async dropClaims(planId, memberId) {
    must(await admin().from("bring_items").update({ claimed_by: null }).eq("plan_id", planId).eq("claimed_by", memberId));
  },
};

// ---------- In memory (dev without Supabase) ----------

type Mem = { kits: Map<string, PlanKitState>; items: BringItemRow[] };
const g = globalThis as unknown as { __dibsKits?: Mem };
const mem: Mem = (g.__dibsKits ??= { kits: new Map<string, PlanKitState>(), items: [] as BringItemRow[] });

const memoryKits: PlanKitStore = {
  async get(planId) {
    return tidy(mem.kits.get(planId));
  },
  async set(planId, s) {
    mem.kits.set(planId, tidy(s));
  },
  async listItems(planId) {
    return mem.items.filter((i) => i.plan_id === planId);
  },
  async addItem(planId, label) {
    const row: BringItemRow = { id: randomUUID(), plan_id: planId, label, claimed_by: null, created_at: new Date().toISOString() };
    mem.items.push(row);
    return row;
  },
  async removeItem(planId, itemId) {
    mem.items = mem.items.filter((i) => !(i.plan_id === planId && i.id === itemId));
  },
  async claimItem(planId, itemId, memberId) {
    const i = mem.items.find((x) => x.plan_id === planId && x.id === itemId);
    if (i) i.claimed_by = memberId;
  },
  async dropClaims(planId, memberId) {
    for (const i of mem.items) if (i.plan_id === planId && i.claimed_by === memberId) i.claimed_by = null;
  },
};

const usingSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const planKits: PlanKitStore = usingSupabase ? supabaseKits : memoryKits;

/** A new plan's kit: its kind's features on (ARV-152). Never fails the plan if the table isn't there yet. */
export async function startKit(planId: string, category: string | null | undefined): Promise<void> {
  const state = kitStateFor(category);
  if (!state.features_on.length) return;
  try {
    await planKits.set(planId, state);
  } catch (e) {
    report("plan kit start", e);
  }
}
