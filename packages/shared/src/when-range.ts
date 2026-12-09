// "Which day works?" over a date range (ARV-87). Instead of the host putting up a few days, they
// put up a range ("the next 2 weeks"), every day starts as fine, and people cross out the days
// they can't make. Pure, so it's tested.

/** The longest range a host can put up, in days. */
export const MAX_RANGE_DAYS = 21;
/** What the range starts as: today and the 13 days after. */
export const DEFAULT_RANGE_DAYS = 14;
/** How many best days are called out. */
export const BEST_DAYS = 3;

const DAY_MS = 86_400_000;
const isYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** Every day from first to last, both included. */
export function rangeDays(first: string, last: string): string[] {
  if (!isYmd(first) || !isYmd(last) || last < first) return [];
  const out: string[] = [];
  for (let d = first; d <= last && out.length < MAX_RANGE_DAYS; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The last day of a range `days` long starting on `first`. */
export const rangeEnd = (first: string, days: number) => addDays(first, Math.max(1, days) - 1);

/** Why a range can't be put up, or null if it can. `today` is Sydney's date. */
export function checkRange(first: string, last: string, today: string): string | null {
  if (!isYmd(first) || !isYmd(last)) return "Pick the days.";
  if (last < first) return "The range has to end after it starts.";
  if (first < today) return "That's already started. Pick days coming up.";
  if (rangeDays(first, last).length < 2) return "Pick at least two days, or just add the day.";
  if (Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`) >= MAX_RANGE_DAYS * DAY_MS) return `Up to ${MAX_RANGE_DAYS / 7} weeks at a time.`;
  return null;
}

export interface RangeAnswer {
  member_id: string;
  /** Days they can't make, "YYYY-MM-DD". */
  crossed: readonly string[];
}

export interface RangeDayRow {
  day: string;
  /** Member IDs who crossed it out, counting only people who can take part. */
  out: string[];
}

export interface BestDay extends RangeDayRow {
  /** "Everyone can make it", "Everyone but Sam", "Sam and Jo are out", "3 are out". */
  note: string;
}

export interface RankedRange {
  rows: RangeDayRow[];
  /** People who can take part and have answered. */
  answered: string[];
  /** People who can take part and haven't answered yet. */
  waiting: string[];
  /** Up to three days with the fewest out, earliest first on a tie. Empty until someone's answered. */
  best: BestDay[];
}

/**
 * Ranks a range. Only people who can take part (going, and hosts) count, so an answer left behind
 * by someone who stepped down doesn't. Days in the past drop off. Someone who crosses out every
 * day doesn't sink it: the best days are still the ones with the fewest out, shown as
 * "Everyone but Sam".
 */
export function rankRange(
  days: readonly string[],
  answers: readonly RangeAnswer[],
  counted: ReadonlySet<string>,
  firstName: (memberId: string) => string,
  today: string
): RankedRange {
  const live = answers.filter((a) => counted.has(a.member_id));
  const answered = [...new Set(live.map((a) => a.member_id))];
  const waiting = [...counted].filter((id) => !answered.includes(id));
  const rows = days
    .filter((d) => d >= today)
    .map((day) => ({ day, out: [...new Set(live.filter((a) => a.crossed.includes(day)).map((a) => a.member_id))] }));
  if (!answered.length) return { rows, answered, waiting, best: [] };
  const best = [...rows]
    .sort((a, b) => a.out.length - b.out.length || a.day.localeCompare(b.day))
    .slice(0, BEST_DAYS)
    .map((r) => ({ ...r, note: outNote(r.out, waiting.length, firstName) }));
  return { rows, answered, waiting, best };
}

/** How a day's going, in words. Says "so far" while people haven't answered. */
export function outNote(out: readonly string[], waiting: number, firstName: (memberId: string) => string): string {
  const soFar = waiting > 0 ? " so far" : "";
  if (out.length === 0) return waiting > 0 ? "Everyone who's answered can make it" : "Everyone can make it";
  const names = out.map(firstName);
  if (out.length === 1) return `Everyone but ${names[0]}${soFar}`;
  if (out.length === 2) return `${names[0]} and ${names[1]} are out${soFar}`;
  return `${out.length} are out${soFar}`;
}
