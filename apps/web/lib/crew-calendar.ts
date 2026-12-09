import "server-only";
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { crewFeedStatus } from "@dibs/shared/calendar";
import type { Plan } from "@dibs/shared/types";
import { feedIcs } from "./calendar";
import { crews } from "./crews";
import { siteUrl } from "./site";
import { store } from "./store";

/**
 * ARV-101: each member's private calendar link for a crew (/cal/crew/<token>.ics), with every
 * crew plan that's locked in with a time. Same idea as the personal feed: the token is the only
 * key, never logged. It only works while you're in the crew (checked on every fetch, and the row
 * is deleted with the membership). Migration 0036.
 */

const newToken = () => randomBytes(24).toString("base64url");
export const looksLikeFeedToken = (t: string) => /^[A-Za-z0-9_-]{20,64}$/.test(t);
export const crewCalendarUrl = (token: string) => `${siteUrl().replace(/\/$/, "")}/cal/crew/${token}.ics`;

interface FeedStore {
  token(crewId: string, userId: string, reset: boolean): Promise<string>;
  byToken(token: string): Promise<{ crew_id: string; user_id: string } | null>;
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

const supabaseFeeds: FeedStore = {
  async token(crewId, userId, reset) {
    if (!reset) {
      const had = must(await admin().from("crew_calendar_feeds").select("token").eq("crew_id", crewId).eq("user_id", userId).maybeSingle()) as { token: string } | null;
      if (had) return had.token;
    }
    const token = newToken();
    must(await admin().from("crew_calendar_feeds").upsert({ crew_id: crewId, user_id: userId, token, created_at: new Date().toISOString() }));
    return token;
  },
  async byToken(token) {
    return must(await admin().from("crew_calendar_feeds").select("crew_id, user_id").eq("token", token).maybeSingle()) as { crew_id: string; user_id: string } | null;
  },
};

const g = globalThis as unknown as { __dibsCrewFeeds?: Map<string, string> };
const mem = (g.__dibsCrewFeeds ??= new Map<string, string>()); // "crew:user" → token
const memoryFeeds: FeedStore = {
  async token(crewId, userId, reset) {
    const key = `${crewId}:${userId}`;
    if (!reset && mem.has(key)) return mem.get(key)!;
    const token = newToken();
    mem.set(key, token);
    return token;
  },
  async byToken(token) {
    for (const [key, t] of mem) if (t === token) {
      const [crew_id, user_id] = key.split(":") as [string, string];
      return { crew_id, user_id };
    }
    return null;
  },
};

const feeds: FeedStore = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseFeeds : memoryFeeds;

/** Your link for this crew, made the first time you ask. Null if you're not in it. */
export async function crewCalendarLink(crewId: string, userId: string, opts: { reset?: boolean } = {}): Promise<string | null> {
  if (!(await crews.roleIn(crewId, userId))) return null;
  return crewCalendarUrl(await feeds.token(crewId, userId, Boolean(opts.reset)));
}

/** The .ics for a token, or null (unknown, reset, or no longer in the crew). */
export async function crewFeed(token: string): Promise<string | null> {
  if (!looksLikeFeedToken(token)) return null;
  const who = await feeds.byToken(token);
  if (!who || !(await crews.roleIn(who.crew_id, who.user_id))) return null;
  const crew = await crews.getCrew(who.crew_id);
  if (!crew) return null;
  const base = siteUrl().replace(/\/$/, "");
  const events = (
    await Promise.all(
      (await crews.crewPlanIds(crew.id)).map(async (id) => {
        const plan = await store.getPlanById(id);
        if (!plan) return null;
        const me = (await store.listMembers(id)).find((m) => m.user_id === who.user_id) ?? null;
        const status = crewFeedStatus(plan, me);
        if (!status) return null;
        // A typed-in place's address is only for people in the plan.
        const shown: Plan = me ? plan : { ...plan, venue_address: null };
        return { plan: shown, url: `${base}/p/${plan.slug}`, status };
      })
    )
  ).filter((e): e is NonNullable<typeof e> => e !== null);
  return feedIcs(events, { name: `${crew.name} · Dibby`, description: `${crew.name}'s plans. Updates on its own.`, uidPrefix: `crew-${crew.id}` });
}
