// Free or busy on a day of "Which day works?", from the phone's own calendar (ARV-32).
// The app reads events on the phone and keeps them there: only this summary is shown, to that
// person, and nothing about their calendar is sent anywhere. Never titles, never who with.
// Pure, so it's tested.

const TZ = "Australia/Sydney";

/** An event from the phone's calendar, as start and end instants (ms). */
export interface BusyEvent {
  start: number;
  end: number;
  allDay: boolean;
  /** The calendar marks it as free time (holidays, "show as free"): it doesn't count. */
  free?: boolean;
}

/** A stretch of time, in ms. */
export interface Span {
  start: number;
  end: number;
}

export type DayFit =
  /** Nothing on the calendar that day. */
  | { kind: "clear" }
  /** The plan has a time and nothing clashes with it. */
  | { kind: "free-at"; at: number }
  /** Something overlaps the plan's time. */
  | { kind: "clash"; spans: Span[] }
  /** No plan time yet: these are the busy stretches. */
  | { kind: "busy"; spans: Span[] }
  /** Only an all-day event (a trip, a day off): might be busy, might not. */
  | { kind: "all-day" };

/** Overlapping or touching stretches become one, in order. */
export function mergeSpans(spans: Span[]): Span[] {
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  const out: Span[] = [];
  for (const s of sorted) {
    const last = out.at(-1);
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else out.push({ ...s });
  }
  return out;
}

/**
 * How a day looks on their calendar. `day` is the whole day (Sydney midnight to midnight);
 * `slot` is the plan's time on that day, when it has one (two hours, like the calendar invite).
 */
export function dayFit(events: BusyEvent[], day: Span, slot: Span | null): DayFit {
  const on = events.filter((e) => !e.free && e.start < day.end && e.end > day.start);
  const timed = mergeSpans(on.filter((e) => !e.allDay).map((e) => ({ start: Math.max(e.start, day.start), end: Math.min(e.end, day.end) })));
  if (slot) {
    const clash = timed.filter((s) => s.start < slot.end && s.end > slot.start);
    if (clash.length) return { kind: "clash", spans: clash };
  }
  if (timed.length) return slot ? { kind: "free-at", at: slot.start } : { kind: "busy", spans: timed };
  if (on.some((e) => e.allDay)) return { kind: "all-day" };
  return slot ? { kind: "free-at", at: slot.start } : { kind: "clear" };
}

/** "7pm", "7:30pm", Sydney time. */
export function clock(ms: number): string {
  const parts = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(ms));
  const hour = parts.find((p) => p.type === "hour")?.value ?? "";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const half = (parts.find((p) => p.type === "dayPeriod")?.value ?? "").toLowerCase().replace(/\./g, "").replace(/\s/g, "");
  return `${hour}${minute === "00" ? "" : `:${minute}`}${half}`;
}

/** "6–8pm", "11am–2pm", "9pm–1am". Drops the first am/pm when both ends share it. */
export function stretch(s: Span): string {
  const a = clock(s.start);
  const b = clock(s.end);
  const half = (t: string) => t.slice(-2);
  return half(a) === half(b) ? `${a.slice(0, -2)}–${b}` : `${a}–${b}`;
}

/** The line under a day: what the person sees, and only they see it. */
export function fitLine(fit: DayFit): string {
  const list = (spans: Span[]) => {
    const shown = spans.slice(0, 2).map(stretch).join(", ");
    return spans.length > 2 ? `${shown} +${spans.length - 2} more` : shown;
  };
  switch (fit.kind) {
    case "clear":
      return "Nothing in your calendar";
    case "free-at":
      return `Your calendar's clear at ${clock(fit.at)}`;
    case "clash":
      return `Clashes with something ${list(fit.spans)}`;
    case "busy":
      return `Busy ${list(fit.spans)}`;
    case "all-day":
      return "Something on all day";
  }
}

/** Free-looking days, for the tone of the line (it never ticks anything for them). */
export const looksFree = (fit: DayFit) => fit.kind === "clear" || fit.kind === "free-at";
