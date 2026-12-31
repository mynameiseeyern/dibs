import { Linking } from "react-native";
import { createEventInCalendarAsync } from "expo-calendar/legacy";
import { slotMs } from "@dibs/shared/duration";
import type { PlanDetail } from "@dibs/shared/api";
import { API_URL } from "./api";

/**
 * Adding a plan to the phone's calendar (new in 1.1.0). The OS's own "new event" sheet opens with
 * the plan filled in, so it lands in whichever calendar they pick (iCloud, Google, Outlook) and
 * needs no calendar permission. If the sheet can't open, the plan's .ics does the same job.
 *
 * Same shape as the web's .ics (apps/web/lib/calendar.ts): its own length (or two hours), the place, and a link
 * back to the plan for who's coming and what's changed.
 */
export async function addPlanToCalendar(slug: string, detail: PlanDetail): Promise<void> {
  const { plan } = detail;
  if (!plan.starts_at) return;
  const start = new Date(plan.starts_at);
  const url = `${API_URL}/p/${slug}`;
  const location = [plan.place, detail.address].filter(Boolean).join(", ") || undefined;
  try {
    await createEventInCalendarAsync({
      title: plan.title,
      startDate: start,
      endDate: new Date(start.getTime() + slotMs(plan.duration_mins)),
      location,
      notes: `Who's coming and what's changed: ${url}`,
      url,
    });
  } catch {
    if (detail.calendar) await Linking.openURL(detail.calendar).catch(() => {});
  }
}
