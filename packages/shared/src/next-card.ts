// The big card under a plan's info cards: the one thing to do next. Getting people in while it's
// just you, whoever hasn't said yet, what you need the day before, then who came. Worked out on the
// server for the web page and the app (`next` on PlanDetail), which only draw it. While the vote's
// open there isn't one: the vote is the thing to do. Tested in next-card.test.ts.

import { listOf } from "./ask-dibby";
import { planOver } from "./scenes";
import type { MonogramColour, PlanStatus } from "./types";

export interface NextPerson {
  id: string;
  name: string;
  colour: MonogramColour;
}

export interface NextCard {
  /** invite: just you. nudge: some haven't said. soon: today or tomorrow. wrap: it's been, who came? */
  kind: "invite" | "nudge" | "soon" | "wrap";
  title: string;
  body: string;
  /** invite: what goes to the group chat, and the link that goes with it. */
  message?: { text: string; link: string };
  /** nudge: who hasn't said, or who's a maybe. wrap: who said they were in. */
  people?: NextPerson[];
  /** wrap: on to bills afterwards. */
  bills?: boolean;
  /** soon: where to meet, what you're bringing. Icons are Remix names without the `ri-`. */
  facts?: { icon: string; text: string; sub: string }[];
  /** What the button does. Null: nothing to press. "nudge" has Dibby nudge them on the plan. */
  action: "share" | "nudge" | "wrap" | null;
  cta: string | null;
}

export interface NextFacts {
  status: PlanStatus;
  starts_at: string | null;
  duration_mins?: number | null;
  /** You're the organiser or a co-host. */
  host: boolean;
  /** You're going. */
  in: boolean;
  going: number;
  capacity: number | null;
  /** The words and link Share sends. */
  share: { text: string; url: string };
  /** On the plan and haven't answered. */
  pending: NextPerson[];
  /** A crew-only plan: people in the crew who haven't opened it. */
  not_seen: NextPerson[];
  /** Said maybe. */
  maybes: NextPerson[];
  /** Everyone going, for "Who made it?". */
  people: NextPerson[];
  /** Dibby can nudge them now: a host with an account, not already done today. */
  can_nudge: boolean;
  /** Bills come after the wrap-up. */
  bills: boolean;
  /** The plan's details people on it can see (plan-kits.ts), and what you've called dibs on. */
  details: { id: string; label: string; value: string; icon: string }[];
  bringing: string[];
}

const day = (t: number) => Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t)));
const first = (n: string) => n.split(" ")[0]!;

export function nextCard(f: NextFacts, now = Date.now()): NextCard | null {
  if (f.status !== "locked") return null;
  const at = f.starts_at ? Date.parse(f.starts_at) : NaN;
  if (planOver(f.starts_at, now, f.duration_mins)) {
    if (!f.host) return null;
    return { kind: "wrap", title: "Who made it?", body: f.bills ? "Tap anyone who didn't, then split the bill." : "Tap anyone who didn't.", people: f.people, bills: f.bills, action: "wrap", cta: "That's everyone" };
  }
  const started = at <= now;
  if (f.in && !started && f.going <= 1 && (f.capacity === null || f.capacity > f.going))
    return { kind: "invite", title: "Just you so far", body: "Get your mates in. Here's what they'll see:", message: words(f.share), action: "share", cta: "Send to the group chat" };

  const days = Number.isNaN(at) ? null : Math.round((day(at) - day(now)) / 86_400_000);
  const soon = f.in && days !== null && days <= 1 ? soonCard(f, started ? "It's on now" : days <= 0 ? "It's today" : "See you tomorrow") : null;
  // On the day it's what you need. Before that, a host still has people to chase.
  if (soon && days! <= 0) return soon;
  if (f.host && !started) {
    const quiet = [...f.pending, ...f.not_seen];
    const waiting = quiet.length ? quiet : f.maybes;
    const n = waiting.length;
    if (n > 0) {
      const one = first(waiting[0]!.name);
      // A nudge lands on the plan, so it can't reach a crew member who hasn't opened it, and a maybe has answered.
      const nudge = f.can_nudge && f.pending.length === n;
      return {
        kind: "nudge",
        title: quiet.length ? (n === 1 ? `${one} hasn't said yet` : `${n} haven't said yet`) : n === 1 ? `${one}'s still a maybe` : `${n} are still a maybe`,
        body: n === 1 ? (nudge ? "Give them a nudge?" : "A reminder in the group chat might do it.") : `Waiting on ${listOf(waiting.map((p) => first(p.name)), "everyone")}.`,
        people: waiting,
        action: nudge ? "nudge" : "share",
        cta: nudge ? (n === 1 ? "Nudge them" : "Nudge them all") : "Send to the group chat",
      };
    }
  }
  return soon;
}

/** Only worth a card if there's something on it: the info cards already say when and where. */
function soonCard(f: NextFacts, title: string): NextCard | null {
  // Tickets are a link, so they stay in the details below.
  const details = f.details.filter((d) => d.id !== "tickets").sort((a, b) => Number(b.id === "meeting_point") - Number(a.id === "meeting_point"));
  const facts = details.slice(0, f.bringing.length ? 2 : 3).map((d) => ({ icon: d.icon.replace(/^ri-/, ""), text: d.value, sub: d.label }));
  if (f.bringing.length) facts.push({ icon: "shopping-basket-2-line", text: `You're bringing ${listOf(f.bringing.map((b) => b.charAt(0).toLowerCase() + b.slice(1)), "")}`, sub: "You called dibs" });
  return facts.length ? { kind: "soon", title, body: "What you need for it.", facts, action: null, cta: null } : null;
}

/** The share words without the link in them, and the link short enough to read. */
function words({ text, url }: NextFacts["share"]) {
  return { text: text.replace(url, "").replace(/👉/g, "").replace(/\s+/g, " ").trim(), link: url.replace(/^https?:\/\/(www\.)?/, "").replace(/\?.*$/, "") };
}
