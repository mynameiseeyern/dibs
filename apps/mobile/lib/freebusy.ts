import {
  Availability,
  EntityTypes,
  getCalendarPermissionsAsync,
  getCalendarsAsync,
  getEventsAsync,
  requestCalendarPermissionsAsync,
} from "expo-calendar/legacy";
import type { PlanDetail } from "@dibs/shared/api";
import { dayFit, type BusyEvent, type DayFit } from "@dibs/shared/freebusy";

/**
 * Free or busy from the phone's calendar, for "Which day works?" (ARV-32, needs the 1.1.0 build).
 * Read on the phone and kept there: nothing from it is sent anywhere. The person still ticks the
 * days themselves; the calendar just tells them which ones look free.
 */

// The days poll's days, or a date range's with `id` set to the day (ARV-87).
type Days = Pick<NonNullable<PlanDetail["when"]>["days"][number], "id" | "day_start" | "day_end" | "slot_start" | "slot_end">[];

/** "granted", "undetermined" (we can ask), or "denied" (Settings only). */
export async function calendarAccess(): Promise<"granted" | "undetermined" | "denied"> {
  try {
    const p = await getCalendarPermissionsAsync();
    return p.granted ? "granted" : p.canAskAgain ? "undetermined" : "denied";
  } catch {
    // A build without the module (1.0.0): act as if it's off.
    return "denied";
  }
}

export async function askCalendar(): Promise<boolean> {
  try {
    return (await requestCalendarPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

const ms = (d: string | Date) => (typeof d === "string" ? Date.parse(d) : d.getTime());

/** Each day's fit, by day id. Empty if the calendar can't be read. */
export async function readFit(days: Days): Promise<Map<string, DayFit>> {
  const out = new Map<string, DayFit>();
  if (!days.length) return out;
  try {
    const calendars = await getCalendarsAsync(EntityTypes.EVENT);
    if (!calendars.length) return out;
    const from = Math.min(...days.map((d) => Date.parse(d.day_start)));
    const to = Math.max(...days.map((d) => Date.parse(d.day_end)));
    const events = await getEventsAsync(
      calendars.map((c) => c.id),
      new Date(from),
      new Date(to),
    );
    const busy: BusyEvent[] = events.map((e) => ({ start: ms(e.startDate), end: ms(e.endDate), allDay: e.allDay, free: e.availability === Availability.FREE }));
    for (const d of days) {
      const slot = d.slot_start && d.slot_end ? { start: Date.parse(d.slot_start), end: Date.parse(d.slot_end) } : null;
      out.set(d.id, dayFit(busy, { start: Date.parse(d.day_start), end: Date.parse(d.day_end) }, slot));
    }
  } catch (e) {
    console.warn("[freebusy] couldn't read the calendar", e);
  }
  return out;
}
