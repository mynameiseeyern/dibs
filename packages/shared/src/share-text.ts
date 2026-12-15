/**
 * The message that goes with a plan's link, worded for where the plan's at when it's shared:
 * the event first, then who's in, then the weather, then one ask. The server writes it
 * (apps/web/lib/share-text.ts) so the web and the app always say the same thing.
 */
export interface ShareWeather {
  /** "Partly cloudy" */
  label: string;
  /** "24°" or "18–24°" */
  temp: string;
  wet: boolean;
  rainChance: number | null;
}

export interface ShareFacts {
  title: string;
  when: string | null;
  place: string | null;
  url: string;
  /** The place is still up for a vote. */
  voting: boolean;
  deadline: string | null;
  /** Going, counting plus-ones, not the waitlist. */
  going: number;
  /** Null: open, no limit. */
  capacity: number | null;
  waitlist: number;
  /** People we know were asked and haven't said in or can't go. */
  toReply: number;
  /**
   * We know everyone who was asked (a crew-only plan). On a plain link we only know who's opened
   * it, so we never claim everyone's in.
   */
  knowsEveryone: boolean;
  /** Someone who was asked can't go. */
  someOut: boolean;
  /** The person sharing is going, and is a guest rather than a host. */
  amIn: boolean;
  isHost: boolean;
  /** "on": started in the last few hours. "over": finished, or called off. */
  phase: "before" | "on" | "over";
  weather?: ShareWeather | null;
}

export function planShareText(f: ShareFacts): string {
  const head = [f.title, f.when, f.voting ? null : f.place].filter(Boolean).join(" · ");
  const say = (...parts: (string | null | false)[]) => `${parts.filter(Boolean).join(" ")} 👉 ${f.url}`;
  if (f.phase === "over") return say(head);
  if (f.phase === "on") return say(`${head}.`, "It's on now.");

  const vote = f.voting && `Place is up for a vote${f.deadline ? ` till ${f.deadline}` : ""}.`;
  const weather = f.weather ? weatherLine(f.weather) : null;
  const full = f.capacity !== null && f.going >= f.capacity;

  if (full && f.waitlist > 0) return say(`${head}.`, vote, `All ${f.capacity} spots are gone, but there's a waitlist.`, weather, "Want in?");
  // One person isn't "everyone".
  const settled = f.going > 1 && (full || (f.knowsEveryone && f.toReply === 0));
  if (settled) {
    const who = full ? `Full house, all ${f.capacity} spots gone.` : f.someOut ? `Everyone's replied, ${f.going} in.` : "Everyone's in.";
    return say(`${head}.`, who, f.amIn && "Can't wait! 🎉", vote, weather, f.voting ? "Get your vote in" : "All the details");
  }

  const left = f.capacity === null ? null : f.capacity - f.going;
  const count =
    left !== null && !full
      ? `${f.going > 1 ? `${f.going} in, ` : ""}${left} ${left === 1 ? "spot" : "spots"} left.`
      : f.going > 1
        ? f.toReply > 0
          ? `${f.going} in, ${f.toReply} still to reply.`
          : `${f.going} in so far.`
        : null;
  const mine = f.amIn && !f.isHost;
  return say(`${mine ? "I'm in for " : ""}${head}.`, vote, count, weather, mine ? "You coming?" : "You in?");
}

/** The message stays in the chat after the forecast moves on, so it always says it's a forecast. */
function weatherLine(w: ShareWeather): string {
  if (w.wet) return `Forecast says ${w.rainChance ? `${w.rainChance}% chance of rain` : w.label.toLowerCase()}, ${w.temp}, so bring a brolly ☔`;
  return `Forecast says ${w.label.toLowerCase()}, ${w.temp}.`;
}
