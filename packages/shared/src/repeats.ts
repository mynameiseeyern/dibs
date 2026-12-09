// Recurring crew plans (ARV-99). A crew plan can repeat: same spot each time, or a fresh vote on
// last time's places. Dibby makes the next one once the current one's started. Pure, so it's tested.

export const REPEAT_MODES = ["same", "vote"] as const;
export type RepeatMode = (typeof REPEAT_MODES)[number];
export const REPEAT_EVERY = ["week", "fortnight", "month"] as const;
export type RepeatEvery = (typeof REPEAT_EVERY)[number];

export const MODE_LABEL: Record<RepeatMode, string> = { same: "Same spot", vote: "Fresh vote" };
export const MODE_HINT: Record<RepeatMode, string> = {
  same: "Same day, time and place each time.",
  vote: "Same day and time. Last time's places go up for a vote.",
};
export const EVERY_LABEL: Record<RepeatEvery, string> = { week: "Every week", fortnight: "Every 2 weeks", month: "Every month" };

export const isRepeatMode = (v: unknown): v is RepeatMode => typeof v === "string" && (REPEAT_MODES as readonly string[]).includes(v);
export const isRepeatEvery = (v: unknown): v is RepeatEvery => typeof v === "string" && (REPEAT_EVERY as readonly string[]).includes(v);

const DAY = 86_400_000;

/**
 * The next start after `local` ("YYYY-MM-DDTHH:mm", Sydney wall clock), keeping the wall-clock
 * time so it's 7pm either side of daylight saving. A month on keeps the day of the month,
 * or the last day if the month's shorter (31 Jan → 28 Feb).
 */
export function nextLocal(local: string, every: RepeatEvery): string {
  const ymd = local.slice(0, 10);
  const time = local.slice(11, 16);
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  let next: string;
  if (every === "month") {
    const ny = m === 12 ? y + 1 : y;
    const nm = m === 12 ? 1 : m + 1;
    const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    next = `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
  } else {
    next = new Date(Date.parse(`${ymd}T00:00:00Z`) + (every === "week" ? 7 : 14) * DAY).toISOString().slice(0, 10);
  }
  return `${next}T${time}`;
}

/** "Every week, same spot" for a plan's line and the chat. */
export const repeatLabel = (mode: RepeatMode, every: RepeatEvery) => `${EVERY_LABEL[every]}, ${mode === "same" ? "same spot" : "fresh vote"}`;

/**
 * Whether it's time to make the next one: once the current one's start has come (so there's
 * always one coming up), or straight away if the current one was deleted.
 */
export const dueForNext = (currentStart: string, now: number) => Date.parse(currentStart) <= now;

/** `GET/POST /api/v1/plans/:slug/repeat`: what Edit plan shows for repeating. */
export interface RepeatState {
  /** It's a crew plan, so repeating applies at all. Edit plan hides the section otherwise. */
  crew: boolean;
  /** The organiser can turn it on here. Otherwise `reason` says why not. */
  can: boolean;
  reason: string | null;
  /** Null: just this once. */
  mode: RepeatMode | null;
  every: RepeatEvery;
  /** "Every week, same spot", or null when it doesn't repeat. */
  label: string | null;
}

/** `POST /api/v1/plans/:slug/repeat`. `mode: null` stops it repeating. */
export interface RepeatRequest {
  mode: RepeatMode | null;
  every: RepeatEvery;
}
