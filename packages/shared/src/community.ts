/**
 * Reactions and upvotes in Updates (like Up's in-app posts): people react to an update with one
 * of five emoji, and upvote the feature requests Ee has chosen to show. Accounts only.
 * Rules live here so the routes, the web's server actions and /admin agree. API shapes too,
 * add-only like api.ts (old app versions stay installed).
 *
 * Counts only: nobody sees who reacted or voted, Ee included. Nothing here goes to the AI.
 */

/** The five reactions, in the order they show. A fixed set, so there's nothing to moderate. */
export const REACTIONS = ["🔥", "😍", "🙌", "😂", "👀"] as const;
export type Reaction = (typeof REACTIONS)[number];

/** What a screen reader says for each. */
export const REACTION_LABEL: Record<Reaction, string> = {
  "🔥": "Fire",
  "😍": "Love it",
  "🙌": "Yes",
  "😂": "Haha",
  "👀": "Ooh",
};

export const isReaction = (v: unknown): v is Reaction => typeof v === "string" && (REACTIONS as readonly string[]).includes(v);

export interface ReactionCount {
  emoji: Reaction;
  count: number;
}

/** One update's reactions: every emoji with its count (0s included, in REACTIONS order), and yours. */
export interface UpdateReactions {
  counts: ReactionCount[];
  mine: Reaction | null;
}

/** One reaction per person per update. Rows with an emoji that's no longer in the set are ignored. */
export function tallyReactions(rows: { user_id: string; emoji: string }[], me: string | null): UpdateReactions {
  const n = new Map<Reaction, number>();
  let mine: Reaction | null = null;
  for (const r of rows) {
    if (!isReaction(r.emoji)) continue;
    n.set(r.emoji, (n.get(r.emoji) ?? 0) + 1);
    if (me && r.user_id === me) mine = r.emoji;
  }
  return { counts: REACTIONS.map((emoji) => ({ emoji, count: n.get(emoji) ?? 0 })), mine };
}

/** Tapping your own reaction takes it off; tapping another one swaps to it. */
export const nextReaction = (current: Reaction | null, tapped: Reaction): Reaction | null => (current === tapped ? null : tapped);

/** The counts after you change your reaction, worked out on the phone before the server answers. */
export function withReaction(r: UpdateReactions, to: Reaction | null): UpdateReactions {
  const counts = r.counts.map((c) => ({ ...c, count: c.count - (c.emoji === r.mine ? 1 : 0) + (c.emoji === to ? 1 : 0) }));
  return { counts: counts.map((c) => ({ ...c, count: Math.max(0, c.count) })), mine: to };
}

// ---------- Feature requests people can upvote ----------

/** The request statuses that show in Updates. Shipped and Not doing drop off the list. */
export const VOTABLE_STATUSES = ["open", "planned", "building"] as const;
export type VotableStatus = (typeof VOTABLE_STATUSES)[number];
export const isVotableStatus = (s: unknown): s is VotableStatus => typeof s === "string" && (VOTABLE_STATUSES as readonly string[]).includes(s);

/** The chip next to a request. Open ones get none: they're just asked for. */
export const VOTABLE_LABEL: Record<VotableStatus, string | null> = { open: null, planned: "Planned", building: "Building" };

/** A feature request as people see it in Updates. */
export interface PublicRequest {
  id: string;
  title: string;
  status: VotableStatus;
  votes: number;
  /** Whether you've upvoted it. */
  voted: boolean;
}

/** Most votes first; on a tie, the one further along, then by title. */
export function sortRequests<T extends Pick<PublicRequest, "votes" | "status" | "title">>(list: T[]): T[] {
  // Later in VOTABLE_STATUSES is further along: building beats planned beats open.
  const stage = (s: VotableStatus) => VOTABLE_STATUSES.indexOf(s);
  return [...list].sort((a, b) => b.votes - a.votes || stage(b.status) - stage(a.status) || a.title.localeCompare(b.title));
}

/** The request after you upvote or take your vote back, worked out before the server answers. */
export function withVote(r: PublicRequest, on: boolean): PublicRequest {
  if (r.voted === on) return r;
  return { ...r, voted: on, votes: Math.max(0, r.votes + (on ? 1 : -1)) };
}

/** `POST /api/v1/inbox/updates/:id/react` takes `{ emoji: Reaction | null }` and answers this. */
export interface ReactResponse {
  reactions: UpdateReactions;
}

/** `POST /api/v1/inbox/requests/:id/vote` takes `{ on: boolean }` and answers this. */
export interface VoteResponse {
  request: PublicRequest;
}
