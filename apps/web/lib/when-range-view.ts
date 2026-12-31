import "server-only";
import type { WhenRangeDetail } from "@dibs/shared/api";
import { slotMs } from "@dibs/shared/duration";
import { planAccess } from "@dibs/shared/plans";
import { sydneyDate } from "@dibs/shared/when";
import { rangeDays, rankRange } from "@dibs/shared/when-range";
import { isoToLocal, localToIso } from "./time";
import type { PlanView } from "./viewer";
import { whenRanges } from "./when-range";

const TZ = "Australia/Sydney";
const nextDay = (ymd: string) => new Date(Date.parse(`${ymd}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(iso));

/**
 * A plan's "Which day works?" range as the web page and the app both show it (ARV-87), or null
 * when there isn't one. Open while the plan's voting or locked and hasn't started, to people in it.
 */
export async function rangeFor(view: PlanView): Promise<WhenRangeDetail | null> {
  const { plan, members, me } = view;
  const started = plan.starts_at ? Date.parse(plan.starts_at) < Date.now() : false;
  if (!me || started || (plan.status !== "voting" && plan.status !== "locked")) return null;
  const range = await whenRanges.get(plan.id).catch(() => null);
  if (!range) return null;
  const answers = await whenRanges.answers(plan.id);
  // Only people who can take part count.
  const counted = new Set(members.filter((m) => planAccess(m).level === "full").map((m) => m.id));
  const byId = new Map(members.map((m) => [m.id, m]));
  const firstName = (id: string) => byId.get(id)?.display_name.split(" ")[0] ?? "Someone";
  const ranked = rankRange(rangeDays(range.first_day, range.last_day), answers, counted, firstName, sydneyDate(new Date()));
  const planTime = plan.starts_at ? isoToLocal(plan.starts_at).slice(11, 16) : null;
  const mine = answers.find((a) => a.member_id === me.id);

  const day = (ymd: string) => {
    const start = localToIso(`${ymd}T00:00`)!;
    const slotStart = planTime ? localToIso(`${ymd}T${planTime}`) : null;
    return {
      start,
      label: part(start, { weekday: "short", day: "numeric", month: "short" }),
      weekday: part(start, { weekday: "short" }),
      date: part(start, { day: "numeric" }),
      month: part(start, { month: "short" }),
      day_end: localToIso(`${nextDay(ymd)}T00:00`)!,
      slot_start: slotStart,
      slot_end: slotStart ? new Date(Date.parse(slotStart) + slotMs(plan.duration_mins)).toISOString() : null,
    };
  };

  return {
    first_day: range.first_day,
    last_day: range.last_day,
    days: ranked.rows.map((r) => {
      const d = day(r.day);
      return {
        day: r.day,
        label: d.label,
        weekday: d.weekday,
        date: d.date,
        month: d.month,
        day_start: d.start,
        day_end: d.day_end,
        slot_start: d.slot_start,
        slot_end: d.slot_end,
        out: r.out.flatMap((id) => {
          const m = byId.get(id);
          return m ? [{ id: m.id, name: m.display_name, colour: m.colour }] : [];
        }),
        mine: Boolean(mine?.crossed.includes(r.day)),
      };
    }),
    best: ranked.best.map((b) => ({ day: b.day, label: day(b.day).label, note: b.note, out: b.out.length })),
    answered: Boolean(mine),
    out_of: counted.size,
    answered_count: ranked.answered.length,
    plan_time: planTime,
  };
}
