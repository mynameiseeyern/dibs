import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { countIn } from "@dibs/shared/plans";
import { DEFAULT_TYPE, isPlanType, switchPatch, type PlanType } from "@dibs/shared/plan-types";
import type { Plan } from "@dibs/shared/types";
import { store } from "./store";

/**
 * Plan types (ARV-45, migration 0041): one-on-one, group or hosted. Its own store, Supabase or in
 * memory, so lib/store doesn't change. No row means a group plan. Callers check the person's a host.
 */

interface TypeStore {
  get(planId: string): Promise<PlanType | null>;
  set(planId: string, type: PlanType): Promise<void>;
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

const supabaseTypes: TypeStore = {
  async get(planId) {
    const row = must(await admin().from("plan_types").select("type").eq("plan_id", planId).maybeSingle()) as { type: string } | null;
    return row && isPlanType(row.type) ? row.type : null;
  },
  async set(planId, type) {
    must(await admin().from("plan_types").upsert({ plan_id: planId, type, updated_at: new Date().toISOString() }));
  },
};

const g = globalThis as unknown as { __dibsPlanTypes?: Map<string, PlanType> };
const mem = (g.__dibsPlanTypes ??= new Map());
const memoryTypes: TypeStore = {
  async get(planId) {
    return mem.get(planId) ?? null;
  },
  async set(planId, type) {
    mem.set(planId, type);
  },
};

const types: TypeStore = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseTypes : memoryTypes;

/** The plan's type. Never fails: a group plan if it can't tell. */
export async function planType(planId: string): Promise<PlanType> {
  try {
    return (await types.get(planId)) ?? DEFAULT_TYPE;
  } catch (e) {
    console.error("[plan type]", planId, e);
    return DEFAULT_TYPE;
  }
}

/** Sets the type and its defaults: spots and plus-ones. Never bumps anyone already going. */
export async function setPlanType(plan: Plan, type: PlanType): Promise<void> {
  const from = await planType(plan.id);
  await types.set(plan.id, type);
  const going = countIn(await store.listMembers(plan.id));
  const patch = switchPatch(type, going, from, plan.capacity);
  const changed = (patch.capacity !== undefined && patch.capacity !== plan.capacity) || patch.plus_ones !== plan.plus_ones;
  if (changed) await store.updatePlan(plan.id, patch);
}
