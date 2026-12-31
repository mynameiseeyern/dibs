import "server-only";
import { slotMs } from "@dibs/shared/duration";
import { canPostNote } from "@dibs/shared/activity";
import { askLog, canAsk } from "@dibs/shared/ask-dibby";
import { whenRanges } from "./when-range";
import { billsEntry } from "./bills-view";
import { rangeFor } from "./when-range-view";
import { toPlanSummary, type PlanDetail, type PlanPerson } from "@dibs/shared/api";
import type { Message, PlanMember } from "@dibs/shared/types";
import { canDeletePlan, countIn, extraOn, hostBlock, planAccess, READ_ONLY_NOTE, unreadCount } from "@dibs/shared/plans";
import { picksAllowed } from "@dibs/shared/votes";
import { MAX_TIMES, isWholeDay, rankTimes } from "@dibs/shared/when";
import { personKey } from "@dibs/shared/moderation";
import { apiGuest, apiOrganiser } from "./api-auth";
import { asViewer } from "./api-viewer";
import { store } from "./store";
import { REACTIONS } from "./store/types";
import { canAddToCalendar, googleCalendarLink, outlookCalendarLink } from "./calendar";
import { mapsLink } from "./places";
import { quickShareText } from "./share-text";
import { siteUrl } from "./site";
import { formatDay, formatShort, formatWhen, formatWhenRange, isoToLocal, localToIso } from "./time";
import { loadPlan } from "./viewer";
import { crewGate, crewSuggestionFor } from "./crew-plans";
import { screenFor } from "./moderation";
import { byOf, canUndo, pendingFacts, pendingOf, undoneOf } from "./dibby-card";
import { placesOf } from "./place-ids";
import { dibbyPlaces, optionByDibby, venueByDibby } from "./dibby-places";
import { splitPlanLink } from "./thread-links";
import type { PlanView } from "./viewer";
import { nextCardFor } from "./next-card";
import { nudgeIfDue } from "./nudges";
import { planOver } from "@dibs/shared/scenes";

/** Runs `fn` as the app's person (sign-in, guest pass, or nobody yet), so plan actions see them. */
export async function forApp<T>(req: Request, fn: () => Promise<T>): Promise<T> {
  const [organiser, guest] = await Promise.all([apiOrganiser(req), apiGuest(req)]);
  return asViewer({ organiser, guest }, fn);
}

/** The plan as the app's person sees it. Same rules as the web's plan page (app/p/[slug]/page.tsx). */
export async function planDetail(slug: string): Promise<PlanDetail | null> {
  const view = await loadPlan(slug);
  if (!view) return null;
  const { plan, members, me } = view;
  const access = me ? planAccess(me) : null;
  // Like the web's plan page: anyone with the link sees who's going and the vote (read only);
  // someone who said they can't go doesn't. The chat is only for people in the plan.
  const sees = !me || Boolean(access && access.level !== "hidden");
  const inChat = Boolean(me && access && access.level !== "hidden");

  const [options, votes, firstMessages, reactions, screen] = await Promise.all([
    store.listOptions(plan.id),
    store.listVotes(plan.id),
    sees && extraOn(plan, "chat") ? store.listMessages(plan.id, 50) : Promise.resolve([]),
    inChat && extraOn(plan, "chat") ? store.listReactions(plan.id) : Promise.resolve([]),
    screenFor(me ? personKey(me) : null),
  ]);
  // Dibby's nudges are checked when someone opens the plan, here as on the web's plan page.
  const allMessages = me && (await nudgeIfDue(plan, members, options, votes)) && sees && extraOn(plan, "chat") ? await store.listMessages(plan.id, 50) : firstMessages;
  // Same rule as the web thread: an account that isn't read only can react.
  const canReact = Boolean(me?.user_id && access?.level === "full");
  const byId = new Map(members.map((m) => [m.id, m]));
  // Like the web thread (chat/page.tsx): messages you reported, and anything from people you've blocked, stay hidden.
  const messages = allMessages.filter((m) => {
    if (screen.reported.has(m.id)) return false;
    const author = m.member_id ? byId.get(m.member_id) : null;
    return !(author && screen.blocked.has(personKey(author) ?? ""));
  });
  const host = members.find((m) => m.role === "organiser");
  // The web's HostMenu: only the organiser, while the plan's on (setHost checks the same).
  const canSetHosts = me?.role === "organiser" && plan.status !== "cancelled" && plan.status !== "wrapped";
  const person = (m: PlanMember): PlanPerson => ({
    id: m.id,
    name: m.display_name,
    host: m.role === "organiser" || m.role === "cohost",
    role: m.role,
    ...(canSetHosts ? { host_block: hostBlock(m) } : {}),
    rsvp: m.rsvp,
    waitlisted: m.waitlisted,
    colour: m.colour,
  });
  // The web's Directions button: a place from the map, or a typed-in address for people in the plan.
  const directions = plan.venue_place_id && plan.venue_name ? mapsLink(plan.venue_place_id, plan.venue_name) : me && plan.venue_address ? mapsLink(null, plan.venue_address) : null;

  const onVote = new Set(options.map((o) => o.place_id).filter((id): id is string => Boolean(id)));
  // Dibby's place tiles in the chat need a name for each place still on the vote.
  const placeNames = new Map(options.filter((o) => o.place_id).map((o) => [o.place_id as string, o.label]));
  const picks = await dibbyPlaces(plan.id);
  const sharing = quickShareText(plan, members, me, `${siteUrl()}/p/${plan.slug}`);
  // People in the plan, once it's locked in with a time, until it's been.
  const calendarOn = Boolean(me) && plan.status === "locked" && canAddToCalendar(plan) && !planOver(plan.starts_at, undefined, plan.duration_mins);
  const gate = await crewGate(plan, { userId: view.organiser?.id ?? null, onPlan: Boolean(me) });
  return {
    plan: { ...toPlanSummary(plan, members, formatShort(plan.starts_at)), share_text: await sharing },
    next: await nextCardFor(view, await sharing).catch(() => null),
    crew: gate.crew ? { ...gate.crew, member: gate.crewRole !== null } : null,
    visibility: gate.crewId ? gate.visibility : null,
    can_delete: view.isHost && me?.role === "organiser" ? canDeletePlan(me, members, (await store.listBills(plan.id)).length) : false,
    crew_suggestion: await crewSuggestionFor(plan, members, view.organiser?.id ?? null, view.isHost).catch(() => null),
    host_name: host ? host.display_name.split(" ")[0] : null,
    directions,
    // A typed-in place's address, under its name: only for people in the plan.
    address: me && plan.venue_name && !plan.venue_place_id ? (plan.venue_address ?? null) : null,
    scene: plan.scene ?? null,
    place_by_dibby: Boolean(plan.venue_name) && venueByDibby(plan, options, picks),
    // The web's Add to calendar.
    calendar: calendarOn ? `${siteUrl()}/p/${plan.slug}/calendar` : null,
    // The same choices as the web's Add to calendar sheet.
    calendar_links:
      calendarOn
        ? {
            google: googleCalendarLink(plan, `${siteUrl()}/p/${plan.slug}`),
            outlook: outlookCalendarLink(plan, `${siteUrl()}/p/${plan.slug}`),
            office: outlookCalendarLink(plan, `${siteUrl()}/p/${plan.slug}`, true),
          }
        : null,
    dibby_log: inChat && extraOn(plan, "chat") ? askLog(messages) : [],
    can_ask_dibby: canAsk(me ? { access: planAccess(me).level, hasAccount: Boolean(me.user_id) } : null) && plan.status !== "cancelled",
    // New chat messages since they last opened it, for the Chat button's badge.
    unread: inChat && extraOn(plan, "chat") ? unreadCount(me!.dibby_muted ? messages.filter((m) => !m.auto) : messages, me!) : 0,
    me:
      me && access
        ? {
            name: me.display_name,
            rsvp: me.rsvp,
            waitlisted: me.waitlisted,
            host: view.isHost,
            access: access.level,
            note: access.level === "read" ? READ_ONLY_NOTE[access.why] : access.level === "hidden" ? "You're down as can't go. Tap I'm in to take part." : null,
            canPost: Boolean(me.user_id) && extraOn(plan, "chat"),
            can_note: extraOn(plan, "chat") && canPostNote(me, access.level),
            can_set_hosts: canSetHosts,
            can_step_down: me.role === "cohost" && plan.status !== "cancelled" && plan.status !== "wrapped",
            // Everyone but co-hosts (who have can_step_down) answers going, maybe or can't go, the organiser too.
            can_rsvp: me.role !== "cohost",
          }
        : null,
    going: sees
      ? members
          .filter((m) => m.rsvp === "in" || m.role === "cohost")
          .map(person)
      : null,
    came: sees && plan.status === "wrapped" ? members.filter((m) => m.attended).map((m) => m.display_name.split(" ")[0]) : null,
    ...(canSetHosts
      ? {
          others: (["maybe", null, "out"] as const).flatMap((r) =>
            members.filter((m) => m.rsvp === r && m.role === "guest" && (m.user_id || m.guest_id)).map(person)
          ),
        }
      : {}),
    vote:
      sees && options.length
        ? {
            open: plan.status === "voting",
            maxPicks: picksAllowed(plan, options.length),
            options: options.map((o) => ({
              id: o.id,
              label: o.label,
              // A typed-in place's address is only for people in the plan (the web's voteRows).
              note: o.place_id || me ? o.note : null,
              votes: votes.filter((v) => v.option_id === o.id).length,
              mine: Boolean(me && votes.some((v) => v.option_id === o.id && v.member_id === me.id)),
              place_id: o.place_id && !o.place_id.startsWith("demo:") ? o.place_id : null,
              by_dibby: optionByDibby(o, picks),
            })),
            voters: new Set(votes.map((v) => v.member_id)).size,
            members: members.length,
            closes: plan.status === "voting" ? formatShort(plan.vote_deadline) : null,
          }
        : null,
    when: await whenFor(view),
    bills: await billsEntry(view),
    when_range: await rangeFor(view),
    chat:
      inChat && extraOn(plan, "chat")
        ? {
            // Oldest first, like both stores give them.
            messages: messages
              .filter((m) => !(me!.dibby_muted && m.auto))
              .map((m) => ({
                id: m.id,
                kind: m.kind,
                body: m.kind === "dibby" ? splitPlanLink(m.body).text : m.body,
                ...(m.kind === "dibby" ? dibbyExtras(m, me!, view.isHost, plan.status === "voting", onVote, placeNames) : {}),
                author: m.kind === "dibby" ? "Dibby" : m.member_id ? (byId.get(m.member_id)?.display_name ?? "Former member") : null,
                colour: m.member_id ? (byId.get(m.member_id)?.colour ?? null) : null,
                mine: m.member_id === me!.id,
                at: m.created_at,
                reactions: REACTIONS.map((e) => {
                  const here = reactions.filter((r) => r.message_id === m.id && r.emoji === e);
                  return { emoji: e as string, count: here.length, mine: here.some((r) => r.member_id === me!.id) };
                }).filter((r) => r.count > 0),
              })),
            // The web's pinned line (chat/page.tsx).
            summary: [plan.title, formatWhenRange(plan), plan.venue_name ?? plan.area, `${countIn(members)} going`].filter(Boolean).join(" · "),
            muted: plan.status === "wrapped" ? null : Boolean(me!.dibby_muted),
            react: canReact ? [...REACTIONS] : [],
          }
        : null,
  };
}

const nextDay = (ymd: string) => new Date(Date.parse(`${ymd}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * "Which day works?" for the app: the web plan page's whenRows (app/p/[slug]/page.tsx), plus each
 * day's bounds and the plan's time on it so the phone can check its own calendar. Shown while the
 * plan's voting or locked and hasn't started, when there are days up, or to a host with no time yet.
 */
async function whenFor(view: PlanView): Promise<PlanDetail["when"]> {
  const { plan, members, me } = view;
  const started = plan.starts_at ? Date.parse(plan.starts_at) < Date.now() : false;
  if (!me || started || (plan.status !== "voting" && plan.status !== "locked")) return null;
  const [times, votes] = await Promise.all([store.listTimes(plan.id), store.listTimeVotes(plan.id)]);
  if (!times.length && !(view.isHost && !plan.starts_at)) return null;
  // A date range is up instead (ARV-87): that's `when_range`.
  if (!times.length && (await whenRanges.get(plan.id).catch(() => null))) return null;
  // Only people who can take part count towards the best day.
  const counted = new Set(members.filter((m) => planAccess(m).level === "full").map((m) => m.id));
  const ranked = rankTimes(times, votes, counted);
  const byId = new Map(members.map((m) => [m.id, m]));
  const planTime = plan.starts_at ? isoToLocal(plan.starts_at).slice(11, 16) : null;
  return {
    days: ranked.rows.map((r) => {
      const local = isoToLocal(r.time.starts_at);
      const ymd = local.slice(0, 10);
      const whole = isWholeDay(local);
      // A whole day is checked at the plan's time if it has one; an older poll's day keeps its own time.
      const slotLocal = whole ? (planTime ? `${ymd}T${planTime}` : null) : local;
      const slotStart = slotLocal ? localToIso(slotLocal) : null;
      return {
        id: r.time.id,
        label: (whole ? formatDay(r.time.starts_at) : formatWhen(r.time.starts_at)) ?? "",
        short: (whole ? formatDay(r.time.starts_at) : formatShort(r.time.starts_at)) ?? "",
        day_start: localToIso(`${ymd}T00:00`)!,
        day_end: localToIso(`${nextDay(ymd)}T00:00`)!,
        slot_start: slotStart,
        slot_end: slotStart ? new Date(Date.parse(slotStart) + slotMs(plan.duration_mins)).toISOString() : null,
        whole_day: whole,
        free: r.free.flatMap((id) => {
          const m = byId.get(id);
          return m ? [{ id: m.id, name: m.display_name, colour: m.colour }] : [];
        }),
        mine: r.free.includes(me.id),
      };
    }),
    best_id: ranked.bestId,
    out_of: counted.size,
    max: MAX_TIMES,
    plan_time: planTime,
  };
}

/** Dibby's message for the app: the new-plan link, the confirm card (for the asker) and Undo (ARV-59). */
function dibbyExtras(m: Message, me: { id: string; user_id: string | null }, isHost: boolean, voting: boolean, onVote: Set<string>, placeNames: Map<string, string>) {
  const pending = me.user_id && byOf(m.template) === me.id ? pendingOf(m.template) : null;
  const undoable = placesOf(m.template).filter((id) => onVote.has(id)).length;
  return {
    plan_link: splitPlanLink(m.body).slug,
    confirm: pending ? { title: pending.title, facts: pendingFacts(pending) } : null,
    undo: voting && !undoneOf(m.template) && canUndo(m.template, me, isHost) ? undoable : 0,
    // Same as the web's Thread: the places it added, unless they were undone.
    places: (undoneOf(m.template) ? [] : placesOf(m.template)).map((id) => ({
      place_id: id,
      name: placeNames.get(id) ?? "A place Dibby found",
      on_vote: onVote.has(id),
    })),
  };
}
