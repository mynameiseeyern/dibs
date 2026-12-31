// How long a plan runs. Optional: most plans only have a start. Kept as minutes on the plan
// (`plans.duration_mins`, migration 0049), not an end time, so moving the start moves the end with
// it, it can be set before there's a day, and running past midnight just works. Tested in duration.test.ts.

import { sydneyTime } from "./when";

export const MIN_DURATION = 5;
export const MAX_DURATION = 24 * 60;

/** With no end time: calendars and the clash check allow two hours. */
export const DEFAULT_DURATION = 120;

/** The quick picks. Courts and halls go by the hour. */
export const DURATION_PRESETS = [60, 90, 120, 180] as const;

/** Minutes, or null for no end time. Undefined if it isn't a length a plan can be. */
export function readDuration(v: unknown): number | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,4}$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= MIN_DURATION && n <= MAX_DURATION ? n : undefined;
}

/** Kinds that get asked how long while they're being made. Everything else adds it afterwards. */
export const asksHowLong = (category: string | null | undefined) => ["sport", "games"].includes(category?.trim().toLowerCase() ?? "");

/** "1 hour", "1.5 hours", "45 min", "1 hr 40 min". */
export function durationLabel(mins: number): string {
  if (mins < 60) return `${mins} min`;
  if (mins % 30 === 0) return mins === 60 ? "1 hour" : `${mins / 60} hours`;
  return `${Math.floor(mins / 60)} hr ${mins % 60} min`;
}

const toMins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** From one wall clock time to the next: "22:00" to "01:00" is 180. The same time is a whole day. */
export const minsBetween = (start: string, end: string) => (toMins(end) - toMins(start) + 1440) % 1440 || 1440;

/** "19:00" and 90 → "20:30". */
export function endClock(start: string, mins: number): string {
  const t = (toMins(start) + mins) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** When it ends (ms), or null with no start or no end time. */
export function endsAt(startsAt: string | null | undefined, mins: number | null | undefined): number | null {
  const at = startsAt ? Date.parse(startsAt) : NaN;
  return Number.isNaN(at) || !mins ? null : at + mins * 60_000;
}

/** How long to block out, in ms: the plan's own length, or two hours. */
export const slotMs = (mins: number | null | undefined) => (mins || DEFAULT_DURATION) * 60_000;

const parts = (hhmm: string) => {
  const h = Number(hhmm.slice(0, 2));
  return { clock: `${h % 12 || 12}:${hhmm.slice(3, 5)}`, half: h < 12 ? "am" : "pm" };
};

/** "9:00 pm", Sydney time, or null. */
export function endLabel(startsAt: string | null | undefined, mins: number | null | undefined): string | null {
  const end = endsAt(startsAt, mins);
  if (end === null) return null;
  const e = parts(sydneyTime(new Date(end)));
  return `${e.clock} ${e.half}`;
}

/** "7:00 – 9:00 pm", "11:00 am – 1:00 pm", Sydney time, or null with no end time. */
export function timeRange(startsAt: string | null | undefined, mins: number | null | undefined): string | null {
  const end = endLabel(startsAt, mins);
  if (!end) return null;
  const s = parts(sydneyTime(new Date(startsAt!)));
  return `${s.clock}${end.endsWith(s.half) && mins! < 720 ? "" : ` ${s.half}`} – ${end}`;
}

/** The settings row: "2 hours, till 9:00 pm", "2 hours" or "No end time". */
export function howLong(startsAt: string | null, mins: number | null | undefined): string {
  if (!mins) return "No end time";
  const end = endLabel(startsAt, mins);
  return end ? `${durationLabel(mins)}, till ${end}` : durationLabel(mins);
}
