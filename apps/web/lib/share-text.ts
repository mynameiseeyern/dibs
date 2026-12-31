import "server-only";
import { countIn } from "@dibs/shared/plans";
import { planShareText, type ShareFacts, type ShareWeather } from "@dibs/shared/share-text";
import type { Plan, PlanMember } from "@dibs/shared/types";
import { crews } from "./crews";
import { formatShort } from "./time";
import { forecastFor, isWet } from "./weather";

/** The message is frozen once it's in the chat, so only share a forecast that's close enough to hold up. */
const WEATHER_DAYS = 5;
const ON_FOR_MS = 6 * 3600 * 1000;

/**
 * The words that go with a plan's link, for the person sharing it (rules in @dibs/shared/share-text).
 * `text` is ready now. `withWeather` is the same plus the forecast, and never rejects: share
 * buttons swap to it when it lands, so sharing never waits on Google.
 */
export async function shareTextFor(plan: Plan, members: PlanMember[], me: PlanMember | null, url: string): Promise<{ text: string; withWeather: Promise<string> }> {
  const now = Date.now();
  const start = plan.starts_at ? Date.parse(plan.starts_at) : null;
  const active = plan.status === "voting" || plan.status === "locked";
  const phase: ShareFacts["phase"] = !active ? "over" : start === null || start > now ? "before" : now - start < (plan.duration_mins ? plan.duration_mins * 60_000 : ON_FOR_MS) ? "on" : "over";

  // Only a crew-only plan has a full list of who was asked.
  const asked = await crewAsked(plan);
  const rsvpOf = new Map(members.filter((m) => m.user_id).map((m) => [m.user_id as string, m.rsvp]));
  const answers = asked ? asked.map((id) => rsvpOf.get(id) ?? null) : members.map((m) => m.rsvp);
  const facts: ShareFacts = {
    title: plan.title,
    when: formatShort(plan.starts_at),
    place: plan.venue_name ?? plan.area,
    url,
    voting: plan.status === "voting" && !plan.venue_name,
    deadline: formatShort(plan.vote_deadline),
    going: countIn(members),
    capacity: plan.capacity,
    waitlist: members.filter((m) => m.waitlisted).length,
    // A crew's maybes are still to lock in; on a plain link only count people who haven't answered.
    toReply: answers.filter((r) => r === null || (asked !== null && r === "maybe")).length,
    knowsEveryone: asked !== null,
    someOut: answers.includes("out"),
    amIn: Boolean(me && me.rsvp === "in" && !me.waitlisted),
    isHost: me?.role === "organiser" || me?.role === "cohost",
    phase,
  };
  const text = planShareText(facts);
  const soon = phase === "before" && start !== null && start - now < WEATHER_DAYS * 86_400_000;
  const withWeather = soon
    ? weatherFor(plan).then((weather) => (weather ? planShareText({ ...facts, weather }) : text)).catch(() => text)
    : Promise.resolve(text);
  return { text, withWeather };
}

async function crewAsked(plan: Plan): Promise<string[] | null> {
  try {
    const { crewId, visibility } = await crews.planCrew(plan);
    return crewId && visibility === "crew" ? (await crews.listMembers(crewId)).map((m) => m.user_id) : null;
  } catch {
    return null;
  }
}

async function weatherFor(plan: Plan): Promise<ShareWeather | null> {
  const f = await forecastFor(plan);
  if (!f || f.kind === "too-far") return null;
  return { label: f.label, temp: f.kind === "hour" ? `${f.tempC}°` : `${f.lowC}–${f.highC}°`, wet: isWet(f), rainChance: f.rainChance };
}

/** For the app's API: the forecast if it's quick (it's usually cached), else without it. */
export async function quickShareText(plan: Plan, members: PlanMember[], me: PlanMember | null, url: string): Promise<string> {
  const { text, withWeather } = await shareTextFor(plan, members, me, url);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<string>((done) => (timer = setTimeout(() => done(text), 1200)));
  return Promise.race([withWeather, late]).finally(() => clearTimeout(timer));
}
