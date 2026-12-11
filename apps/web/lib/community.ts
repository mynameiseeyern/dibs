import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  isReaction,
  isVotableStatus,
  sortRequests,
  tallyReactions,
  type PublicRequest,
  type Reaction,
  type UpdateReactions,
} from "@dibs/shared/community";
import { consoleStore } from "./console-store";
import { inbox } from "./inbox";

/**
 * Reactions on updates and upvotes on feature requests (migration 0043). Kept apart from
 * lib/inbox and lib/console-store so this work doesn't touch their files.
 * Supabase with the service key when it's set up, in memory otherwise. The service key skips
 * row-level security, so the person-facing calls below take the signed-in account's id and
 * check what they're touching is there and open to them. Only counts ever leave this file.
 */

interface CommunityStore {
  /** Every reaction on these updates. A handful of updates and one row per person each, so no paging. */
  reactions(noteIds: string[]): Promise<{ note_id: string; user_id: string; emoji: string }[]>;
  /** Sets or clears (null) this person's reaction on an update. */
  setReaction(noteId: string, userId: string, emoji: Reaction | null): Promise<void>;
  /** The requests Ee has put up for votes. */
  shownRequests(): Promise<Set<string>>;
  setShown(requestId: string, shown: boolean): Promise<void>;
  votes(requestIds: string[]): Promise<{ request_id: string; user_id: string }[]>;
  setVote(requestId: string, userId: string, on: boolean): Promise<void>;
}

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

const supabaseCommunity: CommunityStore = {
  async reactions(noteIds) {
    if (!noteIds.length) return [];
    return must(await admin().from("update_reactions").select("note_id, user_id, emoji").in("note_id", noteIds)) as { note_id: string; user_id: string; emoji: string }[];
  },
  async setReaction(noteId, userId, emoji) {
    if (emoji) must(await admin().from("update_reactions").upsert({ note_id: noteId, user_id: userId, emoji, created_at: new Date().toISOString() }, { onConflict: "note_id,user_id" }));
    else must(await admin().from("update_reactions").delete().eq("note_id", noteId).eq("user_id", userId));
  },
  async shownRequests() {
    const rows = must(await admin().from("public_requests").select("request_id")) as { request_id: string }[];
    return new Set(rows.map((r) => r.request_id));
  },
  async setShown(requestId, shown) {
    if (shown) must(await admin().from("public_requests").upsert({ request_id: requestId }, { onConflict: "request_id", ignoreDuplicates: true }));
    else must(await admin().from("public_requests").delete().eq("request_id", requestId));
  },
  async votes(requestIds) {
    if (!requestIds.length) return [];
    return must(await admin().from("request_votes").select("request_id, user_id").in("request_id", requestIds)) as { request_id: string; user_id: string }[];
  },
  async setVote(requestId, userId, on) {
    if (on) must(await admin().from("request_votes").upsert({ request_id: requestId, user_id: userId }, { onConflict: "request_id,user_id", ignoreDuplicates: true }));
    else must(await admin().from("request_votes").delete().eq("request_id", requestId).eq("user_id", userId));
  },
};

// ---------- In memory (local demo mode) ----------

interface MemDb {
  reactions: Map<string, Map<string, string>>;
  shown: Set<string>;
  votes: Map<string, Set<string>>;
}
const g = globalThis as unknown as { __dibsCommunity?: MemDb };
const mem: MemDb = (g.__dibsCommunity ??= { reactions: new Map(), shown: new Set(), votes: new Map() });

const memoryCommunity: CommunityStore = {
  async reactions(noteIds) {
    return noteIds.flatMap((note_id) => [...(mem.reactions.get(note_id) ?? new Map())].map(([user_id, emoji]) => ({ note_id, user_id, emoji })));
  },
  async setReaction(noteId, userId, emoji) {
    const m = mem.reactions.get(noteId) ?? new Map<string, string>();
    if (emoji) m.set(userId, emoji);
    else m.delete(userId);
    mem.reactions.set(noteId, m);
  },
  async shownRequests() {
    return new Set(mem.shown);
  },
  async setShown(requestId, shown) {
    if (shown) mem.shown.add(requestId);
    else mem.shown.delete(requestId);
  },
  async votes(requestIds) {
    return requestIds.flatMap((request_id) => [...(mem.votes.get(request_id) ?? [])].map((user_id) => ({ request_id, user_id })));
  },
  async setVote(requestId, userId, on) {
    const s = mem.votes.get(requestId) ?? new Set<string>();
    if (on) s.add(userId);
    else s.delete(userId);
    mem.votes.set(requestId, s);
  },
};

const usingSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
const store: CommunityStore = usingSupabase ? supabaseCommunity : memoryCommunity;

export class CommunityError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// ---------- Reactions ----------

/** Each update's reactions, for the cards in Updates. */
export async function reactionsFor(userId: string, noteIds: string[]): Promise<Map<string, UpdateReactions>> {
  const rows = await store.reactions(noteIds);
  return new Map(noteIds.map((id) => [id, tallyReactions(rows.filter((r) => r.note_id === id), userId)]));
}

/** Sets your reaction on an update, or takes it off with null. Answers the new counts. */
export async function react(userId: string, noteId: string, emoji: unknown): Promise<UpdateReactions> {
  if (emoji !== null && !isReaction(emoji)) throw new CommunityError("That's not one of the reactions.", 400);
  if (!(await inbox.getUpdate(noteId))) throw new CommunityError("Couldn't find that update.", 404);
  await store.setReaction(noteId, userId, emoji);
  return (await reactionsFor(userId, [noteId])).get(noteId)!;
}

// ---------- Feature requests ----------

/** The requests up for votes that are still open, planned or building. Most votes first. */
export async function publicRequests(userId: string | null): Promise<PublicRequest[]> {
  const [shown, all] = await Promise.all([store.shownRequests(), consoleStore.listRequests()]);
  const open = all.filter((r) => shown.has(r.id) && isVotableStatus(r.status));
  const votes = await store.votes(open.map((r) => r.id));
  return sortRequests(
    open.map((r) => {
      const mine = votes.filter((v) => v.request_id === r.id);
      return { id: r.id, title: r.title, status: r.status as PublicRequest["status"], votes: mine.length, voted: Boolean(userId && mine.some((v) => v.user_id === userId)) };
    }),
  );
}

/** Upvotes a request, or takes the vote back. Only requests that are up for votes. */
export async function vote(userId: string, requestId: string, on: unknown): Promise<PublicRequest> {
  if (typeof on !== "boolean") throw new CommunityError("Say whether it's a vote or not.", 400);
  const r = (await publicRequests(userId)).find((x) => x.id === requestId);
  // Hidden, shipped or made-up ids all look the same.
  if (!r) throw new CommunityError("Couldn't find that request.", 404);
  await store.setVote(requestId, userId, on);
  return (await publicRequests(userId)).find((x) => x.id === requestId) ?? r;
}

// ---------- /admin (callers check isAdmin() first) ----------

/** Which requests are up for votes, and how many votes each has (shown or not). */
export async function requestVotes(requestIds: string[]): Promise<{ shown: Set<string>; votes: Map<string, number> }> {
  const [shown, rows] = await Promise.all([store.shownRequests(), store.votes(requestIds)]);
  const votes = new Map<string, number>();
  for (const v of rows) votes.set(v.request_id, (votes.get(v.request_id) ?? 0) + 1);
  return { shown, votes };
}

export const setRequestShown = (requestId: string, shown: boolean) => store.setShown(requestId, shown);
