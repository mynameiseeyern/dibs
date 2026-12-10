// The home screen's big line and the one under it: a live summary of your plans, not a title.
// "Next hang's Fri arvo." / "2 plans this week, 1 vote still open. Big week."
// It rewrites itself when something changes (say you swipe "can't go" on one).
// Parts of the day are the same words as making a plan: super early, morning, arvo, night, late.

import type { MyPlan } from "@dibs/shared/api";
import { addDays, sydneyToday } from "./dates";

const TZ = "Australia/Sydney";

/** Still on for you: not called off, and you haven't said you can't go. */
export const stillOn = (p: MyPlan) => (p.status === "voting" || p.status === "locked") && p.rsvp !== "out";

function sydney(iso: string) {
  const d = new Date(iso);
  const hour = Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(d));
  return { day: sydneyToday(d), hour };
}

/** "arvo", "night"… for an hour of the day. */
function partOfDay(hour: number): "late" | "super early" | "morning" | "arvo" | "night" {
  if (hour < 5) return "late";
  if (hour < 8) return "super early";
  if (hour < 12) return "morning";
  if (hour < 17) return "arvo";
  if (hour < 22) return "night";
  return "late";
}

/** "tonight", "this arvo", "tomorrow night", "Fri arvo", "Sat 20 Dec". */
export function whenWords(iso: string, now = new Date()): string {
  const { day, hour } = sydney(iso);
  const today = sydneyToday(now);
  const part = partOfDay(hour);
  if (day === today) return part === "night" ? "tonight" : part === "late" ? "later tonight" : `this ${part}`;
  if (day === addDays(today, 1)) return `tomorrow ${part}`;
  const date = new Date(`${day}T00:00:00Z`);
  const weekday = new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short" }).format(date);
  if (day <= addDays(today, 6)) return `${weekday} ${part}`;
  return `${weekday} ${date.getUTCDate()} ${new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", month: "short" }).format(date)}`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One stat under the headline, shown as a pill. */
export type HeadlineStat = { key: "week" | "shaping" | "votes" | "sortOut"; label: string; icon: "calendar-line" | "time-line" | "bar-chart-2-line" | "list-check" };

export type Headline = {
  /** The whole line, for screen readers and anywhere plain text is needed. */
  title: string;
  /** The title split so the "when" can stand out: lead + when + "." ("Next hang's " + "Fri 18 Dec" + "."). */
  lead: string;
  when: string | null;
  /** Counts worth a glance, as pills. Empty when there's nothing to count. */
  stats: HeadlineStat[];
  /** A short closer ("Big week.", "Start something."), only when there are no stats to show. */
  note: string;
  /** Stats and closer as one sentence, for screen readers. */
  sub: string;
};

export function homeHeadline(upcoming: MyPlan[], sortOut: MyPlan[], now = new Date()): Headline {
  const on = upcoming.filter(stillOn);
  const timed = on
    .filter((p) => p.starts_at && Date.parse(p.starts_at) > now.getTime() - 3 * 3600_000)
    .sort((a, b) => Date.parse(a.starts_at!) - Date.parse(b.starts_at!));
  const next = timed[0];
  const nextWhen = next && Date.parse(next.starts_at!) > now.getTime() ? whenWords(next.starts_at!, now) : null;

  const lead = nextWhen
    ? "Next hang's "
    : next
      ? "You're out right now."
      : on.length > 0
        ? "Plans in the works."
        : sortOut.length > 0
          ? "Nothing on. Loose ends though."
          : "Nothing coming up.";
  const title = nextWhen ? `${lead}${nextWhen}.` : lead;

  const weekEnd = now.getTime() + 7 * 86_400_000;
  const thisWeek = timed.filter((p) => Date.parse(p.starts_at!) <= weekEnd).length;
  const votes = on.filter((p) => p.voting || p.status === "voting").length;
  const stats: HeadlineStat[] = [];
  if (thisWeek > 0) stats.push({ key: "week", label: `${plural(thisWeek, "plan")} this week`, icon: "calendar-line" });
  else if (on.length > 0) stats.push({ key: "shaping", label: `${on.length} taking shape`, icon: "time-line" });
  if (votes > 0) stats.push({ key: "votes", label: `${plural(votes, "vote")} open`, icon: "bar-chart-2-line" });
  if (sortOut.length > 0) stats.push({ key: "sortOut", label: `${sortOut.length} to sort out`, icon: "list-check" });

  const closer = thisWeek >= 3 ? "Big week." : thisWeek === 2 ? "Nice." : thisWeek === 1 ? "Easy week." : on.length > 0 ? "" : "Start something.";
  const note = stats.length ? "" : closer;
  const sub = [stats.length ? `${stats.map((s) => s.label).join(", ")}.` : "", closer].filter(Boolean).join(" ");
  return { title, lead, when: nextWhen, stats, note, sub };
}
