import "server-only";
import { revalidatePath } from "next/cache";
import type { AskDibbyAnswer, AskDibbyMenu } from "@dibs/shared/api";
import { ASK_COPY, ASK_KINDS, FREEFORM, REFINES, REFINES_FOR, askText, asksFor, canAct, canAsk, canNudge, listOf, logLine, menuAsks, type AskKind, type AskState, type Refine } from "@dibs/shared/ask-dibby";
import { rankTimes, startOnDay } from "@dibs/shared/when";
import { planAccess } from "@dibs/shared/plans";
import { isGone } from "@dibs/shared/remove-member";
import { isFiltered } from "@dibs/shared/moderation";
import { answerPlan, asSearchMemo, catchUp, groupChatMessage, pickOne, routeAsk, suggestMore } from "./dibby";
import { areaChoices } from "./area";
import { crewBrief } from "./crew-memory";
import { crews } from "./crews";
import { countdown, formatDay, formatWhen, isoToLocal } from "./time";
import { rangeFor } from "./when-range-view";
import { kitDetailFor } from "./plan-kit-view";
import { shareTextFor } from "./share-text";
import { siteUrl } from "./site";
import { getPlace, mapsLink } from "./places";
import { lockTo } from "./plan-ops";
import { report } from "./report";
import { store } from "./store";
import { track } from "./events";
import { withBy } from "./dibby-card";
import { withPlaces } from "./place-ids";
import { loadPlan } from "./viewer";
import { goWithTime, vote } from "@/app/p/[slug]/actions";
import { goWithDay } from "@/app/p/[slug]/when-range-actions";

// Ask Dibby (P-ARV-8): one request, one answer, nothing in the chat until the asker acts on it.
// The request reads the plan (its vote, who's in, the crew's memory), never the chat history.

type View = NonNullable<Awaited<ReturnType<typeof loadPlan>>>;
type Fail = { error: string; status: number };

const MAX_OPTIONS = 8;

function who(view: View) {
  const me = view.me;
  if (!me) return null;
  return { access: planAccess(me).level, hasAccount: Boolean(me.user_id), host: view.isHost };
}

/**
 * What the ask screen offers for this plan, and whether this person can ask at all. `v2`: the
 * client can show the requests from ARV-166 (the web always can; the app says so with `?v=2`).
 */
export async function askMenu(slug: string, { v2 = false }: { v2?: boolean } = {}): Promise<AskDibbyMenu | null> {
  const view = await loadPlan(slug);
  if (!view) return null;
  const me = who(view);
  if (!canAsk(me)) {
    const note = !view.me
      ? "Join the plan to ask Dibby."
      : !view.me.user_id
        ? "Add your email to ask Dibby. One code, no password."
        : "Say you're going to ask Dibby.";
    return { can_ask: false, note, asks: [] };
  }
  const kinds = menuAsks(await stateOf(view, v2));
  return { can_ask: kinds.length > 0, note: kinds.length ? null : "This plan's been called off.", asks: kinds.filter((k): k is Exclude<AskKind, "auto"> => k !== "auto").map((k) => ({ kind: k, ...ASK_COPY[k] })) };
}

export interface AskInput {
  kind: unknown;
  text?: unknown;
  refines?: unknown;
  skip?: unknown;
  area?: unknown;
  near: { lat: number; lng: number } | null;
  ai_consent?: unknown;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const strs = (v: unknown, max = 8) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, max) : []);

/** Run one request. The answer isn't saved: the screen holds it until they act or close. */
export async function ask(slug: string, input: AskInput): Promise<AskDibbyAnswer | Fail> {
  const view = await loadPlan(slug);
  if (!view) return { error: "This plan doesn't exist any more.", status: 404 };
  const me = who(view);
  if (!canAsk(me) || !view.me) return { error: "Say you're going (with your email added) to ask Dibby.", status: 403 };
  // Nothing goes to the AI without their OK (App Store 5.1.2(i)); the app asks first.
  if (input.ai_consent !== true) return { error: "Dibby needs your OK before it reads this. Tap Allow when it asks.", status: 403 };
  const asked = (ASK_KINDS as readonly unknown[]).includes(input.kind) ? (input.kind as AskKind) : null;
  if (!asked) return { error: "Dibby doesn't know that one yet.", status: 400 };
  // These are read straight off the plan, so they work without the AI.
  if (!(["know", "day", "next"] as AskKind[]).includes(asked) && !process.env.ANTHROPIC_API_KEY) return { error: "Dibby isn't switched on yet.", status: 503 };
  const typed = str(input.text, 300);
  if (isFiltered(typed)) return { error: "Dibby can't help with that one.", status: 400 };
  const refines = strs(input.refines).filter((r): r is Refine => (REFINES as readonly string[]).includes(r));
  const options = await store.listOptions(view.plan.id);
  const offered = asksFor(await stateOf(view, true));
  if (view.plan.status === "cancelled") return { error: "This plan's been called off.", status: 409 };

  let kind = asked;
  if (FREEFORM.includes(asked)) {
    // Freeform: Dibby works out which request fits what they typed, or answers it from the plan.
    if (!typed) return { error: "Type what you're after first.", status: 400 };
    if (asked === "auto") {
      const routed = await routeAsk(typed, offered.map((k) => ({ kind: k, hint: ROUTE_HINT[k] })));
      kind = (offered as string[]).includes(routed) ? (routed as AskKind) : "answer";
    }
  } else if (!offered.includes(kind)) {
    return { error: "That's not one for where the plan's at now.", status: 409 };
  }

  // Counted for /admin/usage like an @dibby message: charged to whoever asked.
  await track({ name: "dibby_asked", planId: view.plan.id, userId: view.me.user_id, props: { kind, member: view.me.id, freeform: asked === "auto" } });

  const text = askText(kind, typed, refines);
  try {
    if (kind === "spots") return await spots(view, text, input, options, refines);
    if (kind === "pick") return await pick(view, text, options, strs(input.skip));
    if (kind === "know") return await needToKnow(view);
    if (kind === "share") return await chatMessage(view, text);
    if (kind === "day") return await pickDay(view, strs(input.skip));
    if (kind === "nudge") return await nudgeRest(view, text);
    if (kind === "next") return await planNext(view, refines);
    if (kind === "answer") return await planAnswer(view, typed);
    return await caughtUp(view);
  } catch (e) {
    report("ask dibby", e);
    return { error: "brb, Dibby's having a moment. Try again in a sec.", status: 502 };
  }
}

/** What each request does, for routing a freeform ask (`routeAsk`). */
const ROUTE_HINT: Record<AskKind, string> = {
  spots: "suggest new places to add to the vote (cheaper, closer, a kind of food, an area, more options)",
  pick: "choose one place from what's already on the vote",
  catch_up: "sum up where the plan's at",
  know: "the essentials for the day: time, place, who's coming, what to wear or bring, directions",
  share: "write a message to send to the group chat with the plan's link",
  day: "choose the best day from people's answers",
  nudge: "see who hasn't replied and nudge them",
  next: "plan another one like this",
  auto: "",
  answer: "",
};

/**
 * Anything else someone types (freeform): a question answered from the plan's facts, or, for
 * something Dibby can't do, what they can do instead. Never the chat, the private note or money owed.
 */
async function planAnswer(view: View, typed: string): Promise<AskDibbyAnswer> {
  const { plan, members } = view;
  const going = members.filter((m) => m.rsvp === "in" && !m.waitlisted && !isGone(m)).map((m) => firstOf(m.display_name));
  const facts = [
    `Plan: ${plan.title}. Status: ${plan.status}.`,
    `When: ${plan.starts_at ? formatWhen(plan.starts_at) : "not set yet"}.`,
  ];
  if (plan.status === "voting") {
    const [options, votes] = await Promise.all([store.listOptions(plan.id), store.listVotes(plan.id)]);
    facts.push(`Where: still voting. ${options.map((o) => `${o.label} (${votes.filter((v) => v.option_id === o.id).length} votes)`).join("; ") || "Nothing on the vote yet."}`);
  } else {
    facts.push(`Where: ${plan.venue_name ?? plan.area ?? "not set"}.`);
  }
  facts.push(`Going: ${going.join(", ") || "nobody yet"}. Spots: ${plan.capacity ?? "no limit"}. Waitlist: ${members.filter((m) => m.waitlisted).length}.`);
  // Kit fields (dress code, meeting point…) are for everyone on the plan; the private note never goes.
  const kit = await kitDetailFor(view);
  for (const d of kit?.details ?? []) facts.push(`${d.label}: ${d.value}.`);
  if (kit?.bring.length) facts.push(`Bring list: ${kit.bring.map((b) => `${b.label}${b.claimed_by ? ` (${b.claimed_by.name})` : " (nobody yet)"}`).join(", ")}.`);
  const cant = [
    plan.status !== "voting" ? "Adding places or changing the vote: the place is set, so a host can change it in Edit plan." : "",
    "Booking or paying for anything: people do that themselves.",
    "Messaging people: share the plan to the group chat from the plan page.",
  ].filter(Boolean);
  return { kind: "answer", line: await answerPlan(plan.vibe, facts, typed, cant), refines: [...REFINES_FOR.answer] };
}

/** Where the plan's at, for working out which requests fit. */
async function stateOf(view: View, v2: boolean): Promise<AskState> {
  const options = view.plan.status === "voting" ? (await store.listOptions(view.plan.id)).length : 0;
  const before = !view.plan.starts_at || Date.parse(view.plan.starts_at) > Date.now();
  return {
    status: view.plan.status,
    options,
    room: options < MAX_OPTIONS,
    v2,
    dayPoll: v2 && before ? Boolean(await dayQuestion(view)) : false,
    toReply: v2 && before ? notReplied(view).length : 0,
  };
}

/** People on the plan who haven't said if they're in. */
const notReplied = (view: View) => view.members.filter((m) => !m.rsvp && !m.waitlisted && !isGone(m));

const firstOf = (name: string) => name.trim().split(/\s+/)[0] || "Someone";

type DayPick = { source: "times" | "range"; ref: string; label: string; note: string; ready: boolean };

/**
 * The plan's open day question, best days first, once someone's answered: either the days poll
 * ("I'm free", ranked by most free) or the date range (crossed-out days, fewest out). `ready`:
 * the host can go with it now, without picking a time. Dibby never makes up a day or a time.
 */
async function dayQuestion(view: View): Promise<DayPick[] | null> {
  const { plan, members } = view;
  if (plan.status !== "voting" && plan.status !== "locked") return null;
  const planTime = plan.starts_at ? isoToLocal(plan.starts_at).slice(11, 16) : null;
  const range = await rangeFor(view);
  if (range) {
    if (!range.answered_count || !range.best.length) return null;
    return range.best.map((b) => ({ source: "range" as const, ref: b.day, label: b.label, note: b.note, ready: Boolean(range.plan_time) }));
  }
  const [times, votes] = await Promise.all([store.listTimes(plan.id), store.listTimeVotes(plan.id)]);
  if (times.length < 2) return null;
  const counted = new Set(members.filter((m) => planAccess(m).level === "full").map((m) => m.id));
  const { rows, bestId } = rankTimes(times, votes, counted);
  if (!bestId) return null;
  const now = Date.now();
  return [...rows]
    .filter((r) => r.free.length > 0)
    .sort((a, b) => b.free.length - a.free.length || Date.parse(a.time.starts_at) - Date.parse(b.time.starts_at))
    .slice(0, 3)
    .map((r) => {
      const local = startOnDay(isoToLocal(r.time.starts_at), null, planTime);
      const whole = isoToLocal(r.time.starts_at).slice(11, 16) === "00:00";
      return {
        source: "times" as const,
        ref: r.time.id,
        label: (whole ? formatDay(r.time.starts_at) : formatWhen(r.time.starts_at)) ?? "",
        note: `${r.free.length} of ${counted.size} free`,
        ready: Boolean(local) && Date.parse(r.time.starts_at) > now,
      };
    });
}

/** Pick a day (ARV-169): the best day from the answers, straight off the plan, no AI. Hosts can go with it. */
async function pickDay(view: View, skip: string[]): Promise<AskDibbyAnswer> {
  const days = (await dayQuestion(view)) ?? [];
  const pool = days.filter((d) => !skip.includes(d.ref));
  const best = pool[0] ?? days[0];
  if (!best) return { kind: "day", line: "Nobody's said which days work yet. Give it a bit.", refines: [] };
  const action = canAct("lock", who(view)) && best.ready ? { kind: "day" as const, label: `Go with ${best.label.split(" · ")[0]}` } : null;
  const more = (pool.length ? pool : days).slice(1);
  return {
    kind: "day",
    line: `${best.label.split(" · ")[0]}'s the one. ${best.note}.`,
    day: { source: best.source, ref: best.ref, label: best.label },
    facts: [best, ...more].map((d, i) => ({ icon: i === 0 ? "calendar-check-line" : "calendar-line", text: d.label, sub: d.note })),
    action,
    refines: pool.length > 1 ? [...REFINES_FOR.day] : [],
  };
}

/** When Dibby last nudged this plan from Ask Dibby, if it has. */
export async function lastNudge(view: View): Promise<string | null> {
  const recent = await store.listMessages(view.plan.id, 100);
  const hit = recent
    .filter((m) => m.kind === "dibby" && m.template && typeof m.template === "object" && (m.template as { nudge?: unknown }).nudge === true)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return hit?.created_at ?? null;
}

/**
 * Nudge the rest (ARV-168): who hasn't said, and a message for the group chat. Hosts can also
 * have Dibby nudge them here, once a day; that's one Dibby line, which pushes like any other.
 */
async function nudgeRest(view: View, text: string): Promise<AskDibbyAnswer> {
  const names = notReplied(view).map((m) => firstOf(m.display_name));
  if (!names.length) return { kind: "nudge", line: "Everyone's said already. Nice.", refines: [] };
  const url = `${siteUrl()}/p/${view.plan.slug}?v=${view.plan.version}`;
  const when = view.plan.starts_at ? formatDay(view.plan.starts_at) : null;
  const base = `${listOf(names, "everyone")}, are you in for ${view.plan.title}${when ? ` on ${when}` : ""}? Say on the plan`;
  const message = await groupChatMessage(view.plan.vibe, base, text);
  const host = canAct("lock", who(view));
  const fresh = host && canNudge(await lastNudge(view));
  return {
    kind: "nudge",
    line: names.length === 1 ? `${names[0]} hasn't said yet.` : `${names.length} people haven't said yet.`,
    facts: [{ icon: "group-line", text: listOf(names, "everyone", 6), sub: host && !fresh ? "Dibby nudged them in the last day, so share this one instead" : "Haven't said if they're in" }],
    message: { text: message, url },
    action: fresh ? { kind: "nudge", label: "Nudge them here" } : { kind: "share", label: "Share to the group chat" },
    refines: [...REFINES_FOR.nudge],
  };
}

/**
 * Plan the next one (ARV-171): round two, started from this plan, no AI. Same spot by default
 * (Somewhere new drops it); a crew plan stays with the crew. It only opens make-a-plan, filled
 * in: Dibby never makes a plan or invites anyone on its own.
 */
async function planNext(view: View, refines: Refine[]): Promise<AskDibbyAnswer> {
  const { plan } = view;
  const { crewId } = await crews.planCrew(plan).catch(() => ({ crewId: null as string | null }));
  const crew = crewId ? await crews.getCrew(crewId).catch(() => null) : null;
  const had = plan.venue_name;
  // The later of Same spot and Somewhere new wins.
  const last = [...refines].reverse().find((r) => r === "same_spot" || r === "somewhere_new");
  const same = Boolean(had) && last !== "somewhere_new";
  const facts: NonNullable<AskDibbyAnswer["facts"]> = [];
  if (same) facts.push({ icon: "map-pin-line", text: had!, sub: "Same spot as last time" });
  facts.push(
    crew
      ? { icon: "group-line", text: `${crew.emoji} ${crew.name}`.trim(), sub: "It goes to the crew" }
      : { icon: "group-line", text: "Same group chat", sub: "Drop the new link where you dropped this one" }
  );
  return {
    kind: "next",
    line: same ? `Round two at ${had}?` : had ? "Somewhere new it is." : "Round two?",
    next: { title: plan.title, place_id: same ? plan.venue_place_id : null, place_name: same ? had : null, crew_id: crew ? crewId : null },
    facts,
    action: { kind: "next", label: "Plan it" },
    refines: had ? [same ? "somewhere_new" : "same_spot"] : [],
  };
}

async function memoryFor(view: View) {
  return crewBrief((await crews.planCrew(view.plan)).crewId);
}

async function spots(view: View, text: string, input: AskInput, options: { place_id: string | null; label: string }[], refines: Refine[]): Promise<AskDibbyAnswer> {
  const recent = await store.listMessages(view.plan.id, 30);
  const memo = [...recent].reverse().map((m) => (m.kind === "dibby" ? asSearchMemo(m.template) : null)).find(Boolean) ?? null;
  // A chip they picked when Dibby asked where wins, then where Dibby last looked, then near them, then the plan's area.
  const picked = str(input.area, 80) || null;
  const area = picked ?? memo?.area ?? (input.near ? null : view.plan.area);
  // Try again skips what Dibby showed last time, as well as what's on the vote.
  const skipped = strs(input.skip).map((id) => ({ placeId: id, label: "" }));
  const more = await suggestMore(text, view.plan.vibe, area, [...options.map((o) => ({ placeId: o.place_id, label: o.label })), ...skipped], input.near, view.plan.category);
  if (more.ask) {
    const seen = [...recent].reverse().map((m) => (m.kind === "dibby" ? asSearchMemo(m.template)?.area : null));
    return { kind: "spots", line: more.reply, refines: [], question: { text: more.reply, chips: areaChoices(seen, view.plan.area) } };
  }
  const room = Math.max(0, MAX_OPTIONS - options.length);
  const places = more.venues.filter((v) => v.placeId).slice(0, Math.min(3, room)).map((v) => ({ place_id: v.placeId!, name: v.name, address: v.address ?? null }));
  if (!places.length) {
    return { kind: "spots", line: "Couldn't find anything new for that on Maps. Try a different ask, or another area.", refines: refines.includes("again") ? ["different"] : ["different", "again"] };
  }
  return {
    kind: "spots",
    line: more.reply,
    places,
    action: canAct("add_spots", who(view)) ? { kind: "add_spots", label: places.length === 1 ? "Add to vote" : "Add them to the vote" } : null,
    refines: [...REFINES_FOR.spots],
  };
}

async function pick(view: View, text: string, options: { id: string; label: string; place_id: string | null }[], skip: string[]): Promise<AskDibbyAnswer> {
  const votes = await store.listVotes(view.plan.id);
  const counted = options.map((o) => ({ id: o.id, label: o.label, votes: votes.filter((v) => v.option_id === o.id).length }));
  const chosen = await pickOne(text, view.plan.vibe, counted, skip, await memoryFor(view));
  const option = chosen && options.find((o) => o.id === chosen.id);
  if (!chosen || !option) return { kind: "pick", line: "Nothing on the vote to pick from yet.", refines: [] };
  const me = who(view);
  const mine = view.me ? votes.some((v) => v.option_id === option.id && v.member_id === view.me!.id) : false;
  const action = canAct("lock", me)
    ? { kind: "lock" as const, label: "Lock it in" }
    : canAct("vote", me) && !mine
      ? { kind: "vote" as const, label: "Vote for it" }
      : null;
  return { kind: "pick", line: chosen.reply, pick: { option_id: option.id, label: option.label, place_id: option.place_id }, action, refines: [...REFINES_FOR.pick] };
}

async function caughtUp(view: View): Promise<AskDibbyAnswer> {
  const { plan, members } = view;
  const going = members.filter((m) => m.rsvp === "in" && !m.waitlisted).map((m) => m.display_name.split(" ")[0]);
  const maybe = members.filter((m) => m.rsvp === "maybe").length;
  const quiet = members.filter((m) => !m.rsvp).length;
  const facts = [`Plan: ${plan.title}. Status: ${plan.status}.`, `When: ${plan.starts_at ? formatWhen(plan.starts_at) : "not set yet"}.`];
  if (plan.status === "voting") {
    const [options, votes] = await Promise.all([store.listOptions(plan.id), store.listVotes(plan.id)]);
    facts.push(`Where: still voting. ${options.map((o) => `${o.label} (${votes.filter((v) => v.option_id === o.id).length} votes)`).join("; ") || "Nothing on the vote yet."}`);
  } else {
    facts.push(`Where: ${plan.venue_name ?? "not set"}.`);
  }
  facts.push(`Going: ${going.join(", ") || "nobody yet"}. Maybe: ${maybe}. Haven't replied: ${quiet}.`);
  return { kind: "catch_up", line: await catchUp(plan.vibe, facts), refines: [] };
}

/**
 * What do I need to know? (ARV-167): the essentials for a locked plan, straight from the plan, no
 * AI. The address and the private note only ever reach people going, as on the plan page.
 */
async function needToKnow(view: View): Promise<AskDibbyAnswer> {
  const { plan, members, me } = view;
  const going = members.filter((m) => m.rsvp === "in" && !m.waitlisted && !isGone(m));
  const names = going.map((m) => m.display_name.split(" ")[0]);
  const named = names.length <= 4 ? names.join(", ") : `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
  const when = formatWhen(plan.starts_at);
  const left = countdown(plan.starts_at);
  const facts: NonNullable<AskDibbyAnswer["facts"]> = [];
  facts.push({ icon: "time-line", text: when ?? "Time's not set yet", sub: when && left ? left : null });
  if (plan.venue_name) facts.push({ icon: "map-pin-line", text: plan.venue_name, sub: plan.venue_address ?? null });
  facts.push({ icon: "group-line", text: going.length === 1 ? "1 going" : `${going.length} going`, sub: named || null });
  const kit = await kitDetailFor(view);
  for (const d of kit?.details ?? []) facts.push({ icon: d.icon.replace(/^ri-/, ""), text: d.value, sub: d.label });
  if (kit?.private_note) facts.push({ icon: "lock-2-line", text: kit.private_note, sub: "Only for people going" });
  const mine = kit?.bring.filter((b) => b.mine).map((b) => b.label) ?? [];
  if (mine.length) facts.push({ icon: "shopping-basket-2-line", text: `You're bringing ${mine.join(", ")}`, sub: null });
  const directions = plan.venue_place_id && plan.venue_name ? mapsLink(plan.venue_place_id, plan.venue_name) : me && plan.venue_address ? mapsLink(null, plan.venue_address) : null;
  const line = left === "Tonight" || left === "Tomorrow" ? `${left}'s the day. Here's what you need.` : "Here's the lowdown.";
  return { kind: "know", line, facts, directions, refines: [] };
}

/**
 * Make the group chat message (ARV-170): the share text for where the plan's at, reworded by
 * Dibby. Sharing it happens on the device; nothing's posted or changed here.
 */
async function chatMessage(view: View, text: string): Promise<AskDibbyAnswer> {
  const url = `${siteUrl()}/p/${view.plan.slug}?v=${view.plan.version}`;
  const words = await shareTextFor(view.plan, view.members, view.me, url);
  // The share text ends with the link; Dibby rewords the rest and the link goes back on separately.
  const base = (await words.withWeather).replace(url, "").replace(/https?:\/\/\S+/g, "").trim();
  const message = await groupChatMessage(view.plan.vibe, base, text);
  return {
    kind: "share",
    line: "Here's one for the group chat.",
    message: { text: message, url },
    action: { kind: "share", label: "Share to the group chat" },
    refines: [...REFINES_FOR.share],
  };
}

// ---------- Taking the answer's action ----------

export interface ActInput {
  action: unknown;
  place_ids?: unknown;
  option_id?: unknown;
  /** day: which source and which day (`AskDibbyAnswer.day`). */
  day_source?: unknown;
  day_ref?: unknown;
}

/** Do what the answer offered. This is the only point anything changes, and it logs one line. */
export async function act(slug: string, input: ActInput): Promise<{ ok: true; line: string | null } | Fail> {
  const out = await acting(slug, input);
  if ("ok" in out) {
    revalidatePath(`/p/${slug}`);
    revalidatePath(`/p/${slug}/chat`);
  }
  return out;
}

async function acting(slug: string, input: ActInput): Promise<{ ok: true; line: string | null } | Fail> {
  const view = await loadPlan(slug);
  if (!view?.me) return { error: "Join the plan first.", status: 403 };
  const me = who(view);
  const asker = view.me;

  if (input.action === "day") {
    if (!canAct("lock", me)) return { error: "Only hosts can set the day.", status: 403 };
    const ref = str(input.day_ref, 80);
    const res = input.day_source === "range" ? await goWithDay(slug, ref, null, true) : await goWithTime(slug, ref, null, true);
    if (res.error) return { error: res.error, status: 409 };
    return { ok: true, line: null };
  }

  if (input.action === "nudge") {
    if (!canAct("lock", me)) return { error: "Only hosts can send a nudge.", status: 403 };
    if (view.plan.status !== "voting" && view.plan.status !== "locked") return { error: "This plan's not taking answers any more.", status: 409 };
    if (!canNudge(await lastNudge(view))) return { error: "Dibby already nudged them today. Share it to the group chat instead.", status: 429 };
    const names = notReplied(view).map((m) => firstOf(m.display_name));
    if (!names.length) return { error: "Everyone's said already.", status: 409 };
    // One Dibby line: it pushes to the plan like Dibby's other nudges (people who muted those skip it).
    const line = logLine({ kind: "nudged", names }, asker.display_name);
    await store.addMessage({ planId: view.plan.id, memberId: null, kind: "dibby", body: line, auto: true, template: withBy({ k: "ask", nudge: true }, asker.id) });
    return { ok: true, line };
  }

  if (view.plan.status !== "voting") return { error: "Voting's closed.", status: 409 };

  if (input.action === "add_spots") {
    if (!canAct("add_spots", me)) return { error: "Say you're going to add places.", status: 403 };
    const options = await store.listOptions(view.plan.id);
    const room = Math.max(0, MAX_OPTIONS - options.length);
    if (!room) return { error: "That's plenty of options. Time to vote.", status: 409 };
    const added: { id: string; name: string }[] = [];
    for (const id of strs(input.place_ids, 3).slice(0, room)) {
      if (options.some((o) => o.place_id === id)) continue;
      // Every place on a plan is a real, open business: the server checks before saving.
      const place = await getPlace(id);
      if (!place || options.some((o) => o.label.toLowerCase() === place.name.toLowerCase())) continue;
      // No addedBy: Dibby put it on the vote, so it gets "Picked by Dibby".
      await store.addOption({ planId: view.plan.id, label: place.name, placeId: place.placeId, note: place.address });
      added.push({ id: place.placeId, name: place.name });
    }
    if (!added.length) return { error: "Those are already on the vote.", status: 409 };
    const line = logLine({ kind: "added", names: added.map((a) => a.name) }, asker.display_name);
    await store.addMessage({ planId: view.plan.id, memberId: null, kind: "dibby", body: line, template: withPlaces(withBy({ k: "ask" }, asker.id), added.map((a) => a.id)) });
    return { ok: true, line };
  }

  const optionId = str(input.option_id, 80);
  const option = (await store.listOptions(view.plan.id)).find((o) => o.id === optionId);
  if (!option) return { error: "That place isn't on the vote any more.", status: 409 };

  if (input.action === "lock") {
    if (!canAct("lock", me)) return { error: "Only hosts can lock it in.", status: 403 };
    const line = logLine({ kind: "locked", name: option.label }, asker.display_name);
    if (!(await lockTo(view.plan, option.id, line, asker.id))) return { error: "Couldn't lock it in. Try again.", status: 409 };
    return { ok: true, line };
  }

  if (input.action === "vote") {
    if (!canAct("vote", me)) return { error: "Say you're going to vote.", status: 403 };
    // Their own vote, the usual way (picks limit and all). No log line: it's just a vote.
    const votes = await store.listVotes(view.plan.id);
    if (votes.some((v) => v.option_id === option.id && v.member_id === asker.id)) return { ok: true, line: null };
    const res = await vote(slug, option.id);
    if (res.error) return { error: res.error, status: 409 };
    return { ok: true, line: null };
  }

  return { error: "Dibby doesn't know that one yet.", status: 400 };
}
