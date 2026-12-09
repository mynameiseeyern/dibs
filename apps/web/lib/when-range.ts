import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { RangeAnswer } from "@dibs/shared/when-range";

/**
 * "Which day works?" over a date range (ARV-87, migration 0037): the range on a plan and who's
 * crossed out what. Its own store, Supabase or in memory, so this doesn't touch lib/store.
 * Callers check planAccess (app/p/[slug]/when-range-actions.ts).
 */

export interface WhenRange {
  plan_id: string;
  first_day: string;
  last_day: string;
}

interface RangeStore {
  get(planId: string): Promise<WhenRange | null>;
  set(planId: string, first: string, last: string): Promise<void>;
  /** Takes the range down, and everyone's answers with it. */
  clear(planId: string): Promise<void>;
  answers(planId: string): Promise<RangeAnswer[]>;
  /** Crosses out a day, or puts it back. Answering at all counts as answering. */
  toggle(planId: string, memberId: string, day: string): Promise<void>;
  /** "Any day's fine": answered, nothing crossed out. */
  clearMine(planId: string, memberId: string): Promise<void>;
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
const now = () => new Date().toISOString();

const supabaseRanges: RangeStore = {
  async get(planId) {
    return must(await admin().from("when_ranges").select("plan_id, first_day, last_day").eq("plan_id", planId).maybeSingle()) as WhenRange | null;
  },
  async set(planId, first, last) {
    must(await admin().from("when_ranges").upsert({ plan_id: planId, first_day: first, last_day: last, created_at: now() }));
  },
  async clear(planId) {
    must(await admin().from("when_ranges").delete().eq("plan_id", planId));
  },
  async answers(planId) {
    return must(await admin().from("when_range_answers").select("member_id, crossed").eq("plan_id", planId)) as RangeAnswer[];
  },
  async toggle(planId, memberId, day) {
    const had = must(await admin().from("when_range_answers").select("crossed").eq("plan_id", planId).eq("member_id", memberId).maybeSingle()) as { crossed: string[] } | null;
    const crossed = had?.crossed ?? [];
    const next = crossed.includes(day) ? crossed.filter((d) => d !== day) : [...crossed, day].sort();
    must(await admin().from("when_range_answers").upsert({ plan_id: planId, member_id: memberId, crossed: next, updated_at: now() }));
  },
  async clearMine(planId, memberId) {
    must(await admin().from("when_range_answers").upsert({ plan_id: planId, member_id: memberId, crossed: [], updated_at: now() }));
  },
};

interface MemDb {
  ranges: Map<string, WhenRange>;
  answers: Map<string, Map<string, string[]>>;
}
const g = globalThis as unknown as { __dibsWhenRanges?: MemDb };
const mem: MemDb = (g.__dibsWhenRanges ??= { ranges: new Map(), answers: new Map() });
const memoryRanges: RangeStore = {
  async get(planId) {
    return mem.ranges.get(planId) ?? null;
  },
  async set(planId, first, last) {
    mem.ranges.set(planId, { plan_id: planId, first_day: first, last_day: last });
  },
  async clear(planId) {
    mem.ranges.delete(planId);
    mem.answers.delete(planId);
  },
  async answers(planId) {
    return [...(mem.answers.get(planId) ?? new Map<string, string[]>())].map(([member_id, crossed]) => ({ member_id, crossed }));
  },
  async toggle(planId, memberId, day) {
    const a = mem.answers.get(planId) ?? new Map<string, string[]>();
    const crossed = a.get(memberId) ?? [];
    a.set(memberId, crossed.includes(day) ? crossed.filter((d) => d !== day) : [...crossed, day].sort());
    mem.answers.set(planId, a);
  },
  async clearMine(planId, memberId) {
    const a = mem.answers.get(planId) ?? new Map<string, string[]>();
    a.set(memberId, []);
    mem.answers.set(planId, a);
  },
};

export const whenRanges: RangeStore = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseRanges : memoryRanges;
