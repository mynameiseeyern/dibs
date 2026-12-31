// The plan page's info cards (When, Where, Who, and the bill afterwards), like a station
// departure board: one big fact each, a few plain lines, one number bottom right. Exactly one is
// lit: whatever matters right now. The lit one sits on a painted scene (scenes.ts), except the bill. The web (PlanCards.tsx) and the app (plan-cards.tsx) draw
// what this says, so they always agree. Tested in plan-cards.test.ts.

import { timeRange } from "./duration";
import { planOver } from "./scenes";

const TZ = "Australia/Sydney";

export type PlanCardKind = "when" | "where" | "who" | "bill";

export interface PlanInfoCard {
  kind: PlanCardKind;
  label: string;
  /** The one big fact. */
  big: string;
  lines: string[];
  /** The lines when it's over a scene, where there's less room: two at most. */
  short: string[];
  /** Bottom right: a small label over a number. `arrow`: an arrow instead of the number (directions). */
  metric: string | null;
  num: string | null;
  arrow: boolean;
}

export interface PlanCardFacts {
  status: "voting" | "locked" | "wrapped";
  starts_at: string | null;
  /** Minutes, if there's an end time. */
  duration_mins?: number | null;
  /** The set place, if there is one. */
  place: string | null;
  area: string | null;
  /** A typed-in place's address. Only pass it for people in the plan. */
  address: string | null;
  /** There's a directions link for the place. */
  directions: boolean;
  options: { label: string; votes: number; mine: boolean }[];
  /** When the vote closes on its own ("Thu 7pm"), if it does. */
  closes?: string | null;
  /** They can vote (going or hosting). */
  can_vote: boolean;
  /** "3 of 5" voted. */
  voters: number;
  voter_total: number;
  /** First names of who's in (who came, once it's wrapped). Empty when the viewer can't see them. */
  names: string[];
  going: number;
  capacity: number | null;
  waiting: number;
  /** After wrap-up, for people who came. `mine`/`to_me` are money already written out ("$24.50"). */
  bill: { mine: string | null; to_me: string | null; settled: number; total: number } | null;
}

const day = (ms: number) =>
  Date.parse(`${new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms))}T00:00:00Z`) / 86_400_000;

const card = (c: Pick<PlanInfoCard, "kind" | "label" | "big"> & Partial<PlanInfoCard>): PlanInfoCard => ({ lines: [], short: brief(c.lines ?? []), metric: null, num: null, arrow: false, ...c });

/** Two lines at most: both, or the first and how many more. */
function brief(lines: string[]): string[] {
  return lines.length <= 2 ? lines : [lines[0]!, `+${lines.length - 1} more`];
}

function whenCard(f: PlanCardFacts, now: number): PlanInfoCard {
  if (!f.starts_at) return card({ kind: "when", label: "When", big: "TBA", lines: ["Day still to", "be decided"] });
  const at = new Date(f.starts_at);
  const say = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(at);
  // The label says where the plan's at, so the page needs no status chip: "Locked in for 7:00 pm".
  const base = { kind: "when" as const, label: f.status === "locked" ? "Locked in for" : "When", big: timeRange(f.starts_at, f.duration_mins) ?? say({ hour: "numeric", minute: "2-digit" }), lines: [say({ weekday: "long" }), say({ day: "numeric", month: "long" })] };
  const ms = at.getTime() - now;
  // It's been: ask how it went, instead of a countdown to nothing.
  if (f.status === "wrapped" || planOver(f.starts_at, now, f.duration_mins)) return card({ kind: "when", label: ms <= 0 ? `That was ${say({ weekday: "long" })}` : "All wrapped up", big: "How was it?", lines: [say({ day: "numeric", month: "long" })] });
  if (ms <= 0) return card({ ...base, label: "Started at", metric: "On", num: "Now" });
  const days = day(at.getTime()) - day(now);
  if (days > 0) return card({ ...base, metric: days === 1 ? "Day to go" : "Days to go", num: String(days) });
  const hours = Math.round(ms / 3_600_000);
  return ms < 3_600_000 ? card({ ...base, metric: "Starting", num: "Soon" }) : card({ ...base, metric: hours === 1 ? "Hour to go" : "Hours to go", num: String(hours) });
}

function whereCard(f: PlanCardFacts): PlanInfoCard {
  const base = { kind: "where" as const, label: f.status === "voting" && !f.place && f.closes ? `Where · closes ${f.closes}` : "Where" };
  if (f.place) {
    const sub = f.address ?? (f.area && !f.place.toLowerCase().includes(f.area.toLowerCase()) ? f.area : null);
    return card({ ...base, big: f.place, lines: sub ? [sub] : [], ...(f.directions ? { metric: "Directions", arrow: true } : {}) });
  }
  const around = f.area ? [`Around ${f.area}`] : [];
  if (f.status !== "voting") return card({ ...base, big: f.area ?? "TBA", lines: f.area ? [] : ["Place still to", "be decided"] });
  if (!f.options.length) return card({ ...base, big: f.can_vote ? "Add a place" : "TBA", lines: around.length ? around : ["No places yet"] });

  const ranked = [...f.options].sort((a, b) => b.votes - a.votes);
  const voted = { metric: "Voted", num: `${f.voters} of ${f.voter_total}` };
  // Your turn: say so, with the places as the stops.
  if (f.can_vote && !f.options.some((o) => o.mine)) return card({ ...base, big: "Vote now", ...stops(ranked), ...voted });
  const first = ranked[0]!;
  const top = first.votes;
  const leaders = ranked.filter((o) => o.votes === top);
  if (top === 0) return card({ ...base, big: "Up for a vote", ...stops(ranked), ...voted });
  if (leaders.length > 1) return card({ ...base, big: "It's a tie", ...stops(leaders), ...voted });
  return card({ ...base, big: first.label, lines: ["Ahead so far"], ...voted });
}

/** Places as the stops on the board. */
const stops = (o: { label: string }[]) => ({ lines: names(o.map((x) => x.label)), short: brief(o.map((x) => x.label)) });

/** Up to four lines: four names, or three and "+N more". */
function names(all: string[]): string[] {
  return all.length <= 4 ? all : [...all.slice(0, 3), `+${all.length - 3} more`];
}

function whoCard(f: PlanCardFacts, now: number): PlanInfoCard {
  const base = { kind: "who" as const, label: "Who", lines: names(f.names) };
  if (f.status === "wrapped") return card({ ...base, big: `${f.going} came` });
  // It's been, but nobody's said who came yet. Spots don't matter any more.
  if (planOver(f.starts_at, now, f.duration_mins)) return card({ ...base, big: `${f.going} went` });
  const big = `${f.going} going`;
  if (f.capacity === null) return card({ ...base, big });
  const left = Math.max(f.capacity - f.going, 0);
  if (left === 0) return card({ ...base, big, ...(f.waiting ? { metric: "Waiting", num: String(f.waiting) } : { metric: "Spots", num: "Full" }) });
  return card({ ...base, big, metric: left === 1 ? "Spot left" : "Spots left", num: String(left) });
}

/** Who's number as a few words, for when the faces take the bottom of the card: "1 spot left". */
export function spots(c: PlanInfoCard): string | null {
  if (c.kind !== "who" || !c.metric) return null;
  return c.num === "Full" ? "Full" : `${c.num} ${c.metric.toLowerCase()}`;
}

function billCard(b: NonNullable<PlanCardFacts["bill"]>): PlanInfoCard | null {
  const settled = b.total ? { metric: "Settled", num: `${b.settled} of ${b.total}` } : {};
  if (b.mine) return card({ kind: "bill", label: "Bill", big: `You owe ${b.mine}`, lines: ["Pay whenever", "you're ready"], ...settled });
  if (b.to_me) return card({ kind: "bill", label: "Bill", big: b.to_me, lines: ["Coming back", "to you"], ...settled });
  return null;
}

/**
 * The cards for a plan. `lit` goes on top in violet; `rest` sit under it, plain.
 * Wrapped with money still open: the bill. Voting on a place: Where. Otherwise When.
 */
export function planCards(f: PlanCardFacts, now = Date.now()): { lit: PlanInfoCard; rest: PlanInfoCard[] } {
  const when = whenCard(f, now);
  const where = whereCard(f);
  const who = whoCard(f, now);
  const bill = f.status === "wrapped" && f.bill ? billCard(f.bill) : null;
  if (bill) return { lit: bill, rest: [where, who] };
  if (f.status === "voting" && !f.place) return { lit: where, rest: [when, who] };
  return { lit: when, rest: [where, who] };
}

/** The big fact goes down a size: a long name, or a start and an end time. `limit`: how many letters fit. */
export const goesSmaller = (c: PlanInfoCard, limit = 14) => c.big.length > limit || (c.kind === "when" && c.big.includes("–"));
