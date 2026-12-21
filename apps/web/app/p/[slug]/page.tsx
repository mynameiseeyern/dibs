import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { addPlaceNote, categoryIcon, countIn, extraOn, FORMER_MEMBER, planAccess, READ_ONLY_NOTE, unreadCount, wrapState } from "@dibs/shared/plans";
import { likelyDuplicates } from "@dibs/shared/merge";
import { isGone } from "@dibs/shared/remove-member";
import { formatAud } from "@dibs/shared/bills";
import { planCurrency } from "@dibs/shared/currencies";
import type { PlanMember, Rsvp } from "@dibs/shared/types";
import { PickedByDibby, Wordmark } from "@/components/Logo";
import { AccountButton } from "@/components/AccountButton";
import { Suspense } from "react";
import { Weather, WeatherFact } from "./Weather";
import { SelfieBanner } from "./SelfieBanner";
import "./plan-top.css";
import { RsvpPicker } from "./RsvpPicker";
import { CohostCard } from "./CohostCard";
import { HostMenu, type MergeTarget } from "./HostMenu";
import { InAppBanner } from "@/components/InAppBanner";
import { currentInApp } from "@/lib/inapp";
import { AddToCalendar } from "./AddToCalendar";
import { canAddToCalendar, googleCalendarLink, outlookCalendarLink } from "@/lib/calendar";
import { Once } from "@/components/moments/Once";
import { planStatus } from "@/lib/status";
import { Monogram, MonogramStack } from "@/components/Monogram";
import { LiveRefresh } from "@/components/LiveRefresh";
import { liveVersion } from "@/lib/live-version";
import { mapsLink } from "@/lib/places";
import { closeIfDue } from "@/lib/plan-ops";
import { nudgeIfDue } from "@/lib/nudges";
import { owedToYou, youOwe } from "@/lib/copy";
import { store } from "@/lib/store";
import { countdown, formatDay, formatShort, formatWhen, isoToLocal } from "@/lib/time";
import { shareTextFor } from "@/lib/share-text";
import { loadPlan } from "@/lib/viewer";
import { dibbyPlaces, optionByDibby, venueByDibby } from "@/lib/dibby-places";
import { removeMyPhoto, setPlusOne, removePlusOne, addTime, goWithTime, markFree, removeTime, appInterest, trackShare, addOption, joinPlan, lockPlan, removeMe, removeOption, setRsvp, vote } from "./actions";
import { hostRejoinLink, mergeMembers, removeMember, setDescription, setHost, setMemberRsvp, setPlace } from "./manage/actions";
import { AddDetails } from "./AddDetails";
import { KitSection } from "./KitSection";
import { SaveSpot } from "@/components/SaveSpot";
import { guestRejoinUrl } from "@/lib/rejoin";
import { JoinForm } from "./JoinForm";
import { LinkOpened } from "@/components/LinkOpened";
import { ShareButton } from "./ShareButton";
import { GetTheApp } from "./GetTheApp";
import { CrewPromptLine } from "./CrewPromptLine";
import { crewSuggestionFor } from "@/lib/crew-plans";
import { CameraCard } from "./CameraCard";
import { PhotoRoll } from "./PhotoRoll";
import { ContentMenu } from "@/components/ContentMenu";
import { canEject, personKey, type ReportReason } from "@dibs/shared/moderation";
import { blockMember, hostRemovePhoto, removeFromPlan, reportThing } from "./moderation-actions";
import { loadRoll } from "@/lib/photos";
import { CircleAction } from "@/components/CircleAction";
import { askLog, canAsk, CATCH_UP_AFTER } from "@dibs/shared/ask-dibby";
import { RemovePlusOne } from "./RemovePlusOne";
import { WhoRow, type WhoFace } from "./WhoRow";
import { WhenWorks } from "./WhenWorks";
import { RangeSetup, WhenRange } from "./WhenRange";
import { anyDay, crossDay, endRange, goWithDay, startRange } from "./when-range-actions";
import { rangeFor } from "@/lib/when-range-view";
import { MAX_TIMES, isWholeDay, rankTimes } from "@dibs/shared/when";
import { VoteList } from "./Vote";
import { picksAllowed } from "@dibs/shared/votes";
import { siteUrl } from "@/lib/site";
import { planPreview } from "@/lib/plan-preview";
import * as Button from "@/components/ui/button";
import * as Badge from "@/components/ui/badge";
import * as Alert from "@/components/ui/alert";
import { theRecapNoun } from "@dibs/shared/daypart";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ when?: string; kept?: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return planPreview((await params).slug);
}

const ORDER: (Rsvp | "waitlist" | "none")[] = ["in", "maybe", "waitlist", "none", "out"];
const GROUP_LABEL = { in: "Going", maybe: "Maybe", waitlist: "Waitlist", none: "Hasn't said yet", out: "Can't make it" } as const;
const groupOf = (m: PlanMember) => (m.waitlisted ? "waitlist" : m.rsvp ?? "none");

export default async function PlanPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const askWhen = sp.when === "ask";
  const kept = sp.kept === "1";
  let view = await loadPlan(slug);
  if (!view) notFound();
  // Votes close themselves once the deadline passes.
  if (await closeIfDue(view.plan)) view = (await loadPlan(slug))!;
  const { plan, members, me, isHost } = view;
  // "Turn this into a crew?" (ARV-96): the same people keep turning up. Hosts with an account only.
  const crewSuggestion = await crewSuggestionFor(plan, members, view.organiser?.id ?? null, isHost).catch(() => null);
  const crewWho = crewSuggestion ? crewSuggestion.people.map((p) => p.name.split(" ")[0]).join(", ").replace(/, ([^,]*)$/, " and $1") : "";
  // Going (or hosting): take part. Maybe, not replied, waitlisted: read along. Can't go: hidden.
  const access = me ? planAccess(me) : null;
  const readOnly = access?.level === "read" ? READ_ONLY_NOTE[access.why] : null;
  const [options, votes, firstMessages] = await Promise.all([store.listOptions(plan.id), store.listVotes(plan.id), store.listMessages(plan.id, 50)]);
  // Dibby's automatic nudges are checked on page load (we're on Vercel Hobby: no frequent cron).
  const messages = (await nudgeIfDue(plan, members, options, votes)) ? await store.listMessages(plan.id, 50) : firstMessages;
  // A typed-in option's address (its note) is only for people in the plan.
  const dibbyPicks = await dibbyPlaces(plan.id);
  const placeByDibby = Boolean(plan.venue_name) && venueByDibby(plan, options, dibbyPicks);
  const voteRows = options.map((o) => ({ ...o, byDibby: optionByDibby(o, dibbyPicks), note: o.place_id || me ? o.note : null, votes: votes.filter((v) => v.option_id === o.id).length, mine: Boolean(me && votes.some((v) => v.option_id === o.id && v.member_id === me.id)) }));
  const started = plan.starts_at ? Date.parse(plan.starts_at) < Date.now() : false;

  const site = siteUrl();
  const url = `${site}/p/${plan.slug}?v=${plan.version}`;
  const going = members.filter((m) => m.rsvp === "in" && !m.waitlisted);
  const inCount = countIn(members);
  const when = formatWhen(plan.starts_at);
  const cancelled = plan.status === "cancelled";
  const full = plan.capacity !== null && inCount >= plan.capacity;
  const wrapped = plan.status === "wrapped";
  const wrap = wrapState(plan);
  // After the night, Who came is just the people ticked at wrap-up.
  const came = members.filter((m) => m.attended);

  // After the night: where the money's at, and what the crew said.
  const [bills, shares, recap] = wrapped ? await Promise.all([store.listBills(plan.id), store.listShares(plan.id), store.listRecap(plan.id)]) : [[], [], []];
  const payerOf = new Map(bills.map((b) => [b.id, b.payer_member_id]));
  const owed = shares.filter((x) => x.amount_cents > 0 && x.member_id !== payerOf.get(x.bill_id));
  const open = owed.filter((x) => x.status !== "confirmed");
  const unspun = bills.some((b) => b.split_mode === "roulette" && !b.roulette_loser_id);
  const allSquare = bills.length > 0 && open.length === 0 && !unspun;
  const iOwe = me ? open.filter((x) => x.member_id === me.id).reduce((n, x) => n + x.amount_cents, 0) : 0;
  const owedToMe = me ? open.filter((x) => payerOf.get(x.bill_id) === me.id).reduce((n, x) => n + x.amount_cents, 0) : 0;
  const rated = recap.filter((a) => a.stars);
  const avgStars = rated.length ? rated.reduce((n, a) => n + (a.stars ?? 0), 0) / rated.length : null;
  const mvpVotes = new Map<string, number>();
  for (const a of recap) if (a.mvp_member_id) mvpVotes.set(a.mvp_member_id, (mvpVotes.get(a.mvp_member_id) ?? 0) + 1);
  const mvpId = [...mvpVotes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const firstName = (id: string | undefined) => members.find((m) => m.id === id)?.display_name.split(" ")[0];
  const moment = recap.find((a) => a.best_moment)?.best_moment;
  const iAnswered = Boolean(me && recap.some((a) => a.member_id === me.id));

  const baseStatus = planStatus(plan);
  const status = wrapped && allSquare ? { ...baseStatus, label: "Wrapped · all square", tone: "success" as const, icon: "ri-check-double-line" } : baseStatus;
  const voters = new Set(votes.map((v) => v.member_id)).size;

  // When works? (ARV-21): only people who can take part count towards the best time.
  const whenOpen = Boolean(me) && !started && (plan.status === "voting" || plan.status === "locked");
  const [times, timeVotes] = whenOpen ? await Promise.all([store.listTimes(plan.id), store.listTimeVotes(plan.id)]) : [[], []];
  const counted = new Set(members.filter((m) => planAccess(m).level === "full").map((m) => m.id));
  const ranked = rankTimes(times, timeVotes, counted);
  const byId = new Map(members.map((m) => [m.id, m]));
  // Days on the poll are whole days; an older poll's day-and-time keeps its time.
  const whenRows = ranked.rows.map((r) => ({
    id: r.time.id,
    label: (isWholeDay(isoToLocal(r.time.starts_at)) ? formatDay(r.time.starts_at) : formatWhen(r.time.starts_at)) ?? "",
    short: (isWholeDay(isoToLocal(r.time.starts_at)) ? formatDay(r.time.starts_at) : formatShort(r.time.starts_at)) ?? "",
    wholeDay: isWholeDay(isoToLocal(r.time.starts_at)),
    free: r.free.flatMap((id) => (byId.get(id) ? [byId.get(id)!] : [])),
    mine: Boolean(me && r.free.includes(me.id)),
  }));
  // Or a date range instead of days (ARV-87).
  const range = whenOpen && times.length === 0 ? await rangeFor(view) : null;
  const showWhen = whenOpen && !range && (times.length > 0 || (isHost && (!plan.starts_at || askWhen)));

  // Who's going, at a glance: "3 in · 1 maybe · 2 to reply".
  const maybes = members.filter((m) => m.rsvp === "maybe").length;
  const toReply = members.filter((m) => !m.rsvp && !m.waitlisted).length;
  const waitlist = members.filter((m) => m.waitlisted).length;
  const whoSummary = [`${inCount} in${full ? " (full)" : ""}`, maybes && `${maybes} maybe`, toReply && `${toReply} to reply`, waitlist && `${waitlist} on the waitlist`].filter(Boolean).join(" · ");
  const host = members.find((m) => m.role === "organiser");
  const hostedBy = isHost ? "Hosted by you" : host ? `Hosted by ${host.display_name.split(" ")[0]}` : null;
  // Directions: a place from the map, or a typed-in address for people in the plan.
  const directions = plan.venue_place_id && plan.venue_name ? mapsLink(plan.venue_place_id, plan.venue_name) : me && plan.venue_address ? mapsLink(null, plan.venue_address) : null;
  const calendar = me && canAddToCalendar(plan) && plan.status === "locked";
  // New messages since they last opened the chat, for the badge on the Chat button.
  const unread = me ? unreadCount(me.dibby_muted ? messages.filter((m) => !m.auto) : messages, me) : 0;
  const voteOpen = plan.status === "voting";
  const iAmIn = Boolean(me && me.rsvp === "in" && !me.waitlisted);
  // The group selfie: you first if you're in, else the host, then the rest of the crew.
  const selfieFirst = (iAmIn && me ? going.find((m) => m.id === me.id) : null) ?? (host ? going.find((m) => m.id === host.id) : null);
  const selfieCrew = selfieFirst ? [selfieFirst, ...going.filter((m) => m !== selfieFirst)] : going;
  const line = members.filter((m) => m.waitlisted && m.rsvp === "in").sort((a, b) => (a.waitlisted_at ?? a.joined_at).localeCompare(b.waitlisted_at ?? b.joined_at));
  const waitlistPlace = me?.waitlisted ? line.findIndex((m) => m.id === me.id) + 1 || null : null;
  const showAppPrompt = iAmIn && (!voteOpen || voteRows.some((r) => r.mine));
  // Extras the organiser switched off are hidden; whatever was there stays for if they're back on.
  const chatOn = extraOn(plan, "chat");
  const photosOn = extraOn(plan, "photos");
  const billsOn = extraOn(plan, "bills");
  const recapOn = extraOn(plan, "recap");
  const chatOpen = chatOn && Boolean(me) && access?.level !== "hidden";
  // Pics, during the night. They're revealed at wrap-up in the recap, or here if the recap's off.
  const roll = photosOn && (!wrapped || !recapOn) ? await loadRoll(plan, members, me) : null;
  // Locked in and not over yet: one clean page (hero, facts, actions, who's going) instead of stacked cards.
  const lockedView = plan.status === "locked";
  // Voting and locked in share the one-page layout: crew, title, facts, actions, who's going.
  const onePage = lockedView || plan.status === "voting";
  const [whenDay, whenTime] = when ? when.split(" · ") : [null, null];
  const left = countdown(plan.starts_at);
  const soon = left === "Tonight" || left === "Tomorrow";
  const whenMain = soon ? left : whenDay;
  const whenSub = soon ? [whenDay, whenTime].filter(Boolean).join(" · ") : [whenTime, left?.toLowerCase()].filter(Boolean).join(" · ");
  const spotsLeft = plan.capacity !== null ? Math.max(plan.capacity - inCount, 0) : null;

  // Share: pinned while the plan is still coming together; once it's locked it's one of the actions.
  const shareWords = await shareTextFor(plan, members, me, url);
  const shareProps = {
    tone: isHost ? ("dibs" as const) : ("primary" as const),
    onShare: trackShare.bind(null, slug, isHost ? "invite" : "im_in"),
    title: plan.title,
    url,
    text: shareWords.text,
    better: shareWords.withWeather,
  };

  const shareInStrip = Boolean(me) && lockedView;
  // Locked in: the pinned button is the host's next job, if there is one (a time, then the wrap-up).
  const nextStep: { label: string; icon: string; href: string } | null =
    !lockedView || !isHost || cancelled
      ? null
      : !plan.starts_at
        ? times.length > 0
          ? { label: "Lock in a time", icon: "ri-calendar-check-line", href: "#when" }
          : { label: "Set the time", icon: "ri-calendar-line", href: `/p/${slug}/manage` }
        : wrap === "ready"
          ? { label: "Wrap it up: who came?", icon: "ri-flag-line", href: `/p/${slug}/wrap` }
          : null;
  // What Dibby did here from Ask Dibby, newest first. Tapping goes to that line in the chat.
  const doneByDibby = chatOpen ? askLog(messages) : [];
  // Ask Dibby (P-ARV-8): the people who can post in the chat.
  const askOn = canAsk(me ? { access: access?.level ?? "hidden", hasAccount: Boolean(me.user_id) } : null);
  // Lots happened since they last looked: offer Dibby's two-line catch-up before the chat.
  const catchUpOn = Boolean(chatOpen && askOn && unread >= CATCH_UP_AFTER);
  const dibbyLog = (doneByDibby.length > 0 || catchUpOn) && (
    <section className="dibby-log" aria-label="What Dibby did">
      {catchUpOn && (
        <a className="dibby-log__catch-up" href={`/p/${slug}/ask?kind=catch_up`}>
          <i className="ri-time-line db-icon" aria-hidden="true" />
          <span>{unread} new in the chat. Catch me up</span>
        </a>
      )}
      <ul>
        {doneByDibby.map((l) => (
          <li key={l.id}>
            <a href={`/p/${slug}/chat#m-${l.id}`}>
              <i className="ri-sparkling-line db-icon" aria-hidden="true" />
              <span>{l.line}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
  const planActions = !cancelled && !wrapped && (shareInStrip || isHost || calendar || directions || chatOpen || askOn) && (
    <div className="plan-actions" role="group" aria-label="Plan actions">
      {shareInStrip && <ShareButton circle label="Share" {...shareProps} />}
      {calendar && (
        <AddToCalendar
          links={{
            ics: `/p/${slug}/calendar`,
            google: googleCalendarLink(plan, `${siteUrl()}/p/${slug}`),
            outlook: outlookCalendarLink(plan, `${siteUrl()}/p/${slug}`),
            office: outlookCalendarLink(plan, `${siteUrl()}/p/${slug}`, true),
          }}
        />
      )}
      {directions && <CircleAction icon="ri-direction-line" label="Directions" href={directions} external />}
      {askOn && <CircleAction icon="ri-sparkling-line" label="Ask Dibby" href={`/p/${slug}/ask`} />}
      {chatOpen && (
        <CircleAction
          icon="ri-pulse-line"
          label="Activity"
          href={`/p/${slug}/chat`}
          badge={unread ? (unread > 9 ? "9+" : unread) : undefined}
          badgeLabel={unread ? `${unread} new ${unread === 1 ? "update" : "updates"}` : undefined}
        />
      )}
      {/* Last: guests mostly need the other three. */}
      {isHost && <CircleAction icon="ri-edit-line" label="Edit" href={`/p/${slug}/manage`} />}
    </div>
  );

  // Hosts can fold a guest's extra spot into another one (the same person in two browsers).
  const twins = likelyDuplicates(members, FORMER_MEMBER);
  const inApp = await currentInApp();
  const mergeTargets = (m: PlanMember): MergeTarget[] =>
    members
      .filter((o) => o.id !== m.id && o.display_name !== FORMER_MEMBER && (o.user_id || o.guest_id))
      .map((o) => ({
        id: o.id,
        name: o.display_name,
        detail: `${GROUP_LABEL[groupOf(o)]} · ${o.user_id ? "has an account" : "guest"}`,
        suggested: twins.get(m.id) === o.id || twins.get(o.id) === m.id,
      }))
      .sort((a, b) => Number(b.suggested) - Number(a.suggested));

  const peopleList = (
    <>
      <ul className="people">
        {wrapped &&
          came.map((m) => (
            <li key={m.id} className="person">
              <Monogram name={m.display_name} colour={m.colour} />
              <span className="label-md person__name">
                {m.display_name}
                {m.id === me?.id ? " (you)" : ""}
                <small>{m.role === "organiser" ? "Organiser" : m.role === "cohost" ? "Co-host" : "Came"}</small>
              </span>
              {isHost && m.id !== me?.id && !m.user_id && (
                <HostMenu name={m.display_name} role="guest" canRun={false} why={null} canManage={false} setHost={setHost.bind(null, slug, m.id)} rejoin={hostRejoinLink.bind(null, slug, m.id)} />
              )}
            </li>
          ))}
        {!wrapped &&
          ORDER.flatMap((g) =>
            members
              // Taken off the plan (or banned): their chat keeps their name, the list doesn't.
              .filter((m) => groupOf(m) === g && !isGone(m))
              .flatMap((m) => [
                <li key={m.id} className="person">
                  <Monogram name={m.display_name} colour={m.colour} />
                  <span className="label-md person__name">
                    {/* A +1 with no name rides along: "Ee + 1". A named one gets a row of their own below. */}
                    {m.plus_one && !m.plus_one_name ? `${m.display_name} + 1` : m.display_name}
                    {m.id === me?.id ? " (you)" : ""}
                    <small>
                      {m.role === "organiser" ? "Organiser · " : m.role === "cohost" ? "Co-host · " : ""}
                      {GROUP_LABEL[g]}
                    </small>
                  </span>
                  {isHost && m.plus_one && !m.plus_one_name && m.id !== me?.id && <RemovePlusOne label={`${m.display_name.split(" ")[0]}'s +1`} remove={removePlusOne.bind(null, slug, m.id)} />}
                  {isHost && m.id !== me?.id && m.role !== "organiser" && (me?.role === "organiser" ? (!cancelled && Boolean(m.user_id || m.guest_id)) || g === "in" || m.role === "cohost" || !m.user_id : !m.user_id) && (
                    <HostMenu
                      name={m.display_name}
                      role={m.role === "cohost" ? "cohost" : "guest"}
                      canRun={g === "in" && Boolean(m.user_id)}
                      why={g !== "in" ? `${m.display_name.split(" ")[0]} needs to be going to help run this plan.` : `${m.display_name.split(" ")[0]} joined without the app. They need it to help run a plan.`}
                      setHost={setHost.bind(null, slug, m.id)}
                      rejoin={m.user_id ? undefined : hostRejoinLink.bind(null, slug, m.id)}
                      canManage={me?.role === "organiser"}
                      merge={m.user_id ? undefined : mergeMembers.bind(null, slug, m.id)}
                      mergeTargets={m.user_id ? [] : mergeTargets(m)}
                      rsvp={m.rsvp}
                      setRsvp={me?.role === "organiser" && !cancelled && (m.user_id || m.guest_id) ? setMemberRsvp.bind(null, slug, m.id) : undefined}
                      remove={me?.role === "organiser" && !cancelled && (m.user_id || m.guest_id) ? removeMember.bind(null, slug, m.id) : undefined}
                    />
                  )}
                  {me && m.id !== me.id && personKey(m) && (
                    <ContentMenu
                      title={m.display_name}
                      label={`Report or block ${m.display_name}`}
                      report={reportThing.bind(null, slug, "member", m.id) as (r: ReportReason, n: string) => Promise<{ error?: string }>}
                      block={{ name: m.display_name, act: blockMember.bind(null, slug, m.id) }}
                      remove={canEject(m, me, isHost) ? { label: "Remove and ban", done: "They're off the plan", warn: "Their chat messages and photos go too, and they can't join this plan again.", act: removeFromPlan.bind(null, slug, m.id) } : undefined}
                    />
                  )}
                </li>,
                m.plus_one && m.plus_one_name ? (
                  <li key={`${m.id}-plus`} className="person person--plus">
                    <Monogram name={m.plus_one_name} colour={m.colour} size="sm" />
                    <span className="label-md person__name">
                      {m.plus_one_name}
                      <small>with {m.display_name.split(" ")[0]}</small>
                    </span>
                    {isHost && m.id !== me?.id && <RemovePlusOne label={m.plus_one_name} remove={removePlusOne.bind(null, slug, m.id)} />}
                  </li>
                ) : null,
              ])
          )}
      </ul>
      {crewSuggestion && <CrewPromptLine suggestionKey={crewSuggestion.key} who={crewWho} />}
      {!wrapped && isHost && twins.size > 0 && (
        <p className="paragraph-xs muted who__cap">Same person on here twice? Tap the menu on the extra spot and merge it.</p>
      )}
      {!wrapped && plan.capacity !== null && (
        <p className="paragraph-xs muted who__cap">
          {inCount} of {plan.capacity} spots taken{waitlist ? `. ${waitlist} waiting, and they move up in order as spots open.` : ""}
        </p>
      )}
    </>
  );

  return (
    <>
      <LiveRefresh planId={plan.id} version={liveVersion(plan, members.map(({ chat_seen_at, ...m }) => m), options, votes, messages)} />
      <main className="page plan-page">
        <header className="topbar">
          <Wordmark href={view.here.name ? "/home" : "/"} />
          <div className="topbar__end">
            <AccountButton here={view.here} />
          </div>
        </header>
        {inApp && <InAppBanner inApp={inApp} context="plan" />}

        {kept && (
          <Alert.Root status="success" role="status">
            <Alert.Icon as="i" className="ri-mail-check-line" aria-hidden="true" />
            <div>Plan&rsquo;s made. Check your email for a link to keep it on any device.</div>
          </Alert.Root>
        )}

        {/* 1. The event: what, when, where, who's hosting. Edit, calendar and directions live on it. */}
        {onePage ? (
          <section className="locked" aria-labelledby="plan-h">
            <SelfieBanner slug={plan.slug} crew={selfieCrew} isYou={iAmIn} going={inCount} capacity={plan.capacity} />
            {/* The plan as a ticket: title and host, a tear line, then the stubs. */}
            <div className="ticket">
            <div className="ticket__head">
              <h1 id="plan-h" className="title-h3 plan-title">{plan.title}</h1>
              {hostedBy && <p className="paragraph-md muted">{hostedBy}</p>}
              {plan.description ? <p className="paragraph-sm plan-desc">{plan.description}</p> : isHost && !cancelled && !wrapped ? <AddDetails save={setDescription.bind(null, slug)} /> : null}
            </div>
            <div className="ticket__tear" aria-hidden="true" />
            <dl className="plan-facts ticket__stubs">
              <div className="plan-fact">
                <dt><i className="ri-calendar-line" aria-hidden="true" /> When</dt>
                <dd className="plan-fact__main">{whenMain ?? "To be decided"}</dd>
                {whenSub && <dd className="plan-fact__sub">{whenSub}</dd>}
              </div>
              <div className="plan-fact">
                <dt><i className="ri-map-pin-line" aria-hidden="true" /> Where</dt>
                <dd className="plan-fact__main">{plan.venue_name ?? (voteOpen ? "Up for a vote" : (plan.area ?? "To be decided"))}</dd>
                {/* A typed-in place's address is only for people in the plan. */}
                {!plan.venue_name && voteOpen ? (
                  plan.area ? <dd className="plan-fact__sub">Around {plan.area}</dd> : null
                ) : plan.venue_name && me && !plan.venue_place_id && plan.venue_address ? (
                  <dd className="plan-fact__sub">{plan.venue_address}</dd>
                ) : plan.venue_name && plan.area && !plan.venue_name.toLowerCase().includes(plan.area.toLowerCase()) ? (
                  <dd className="plan-fact__sub">{plan.area}</dd>
                ) : null}
                {placeByDibby && <dd className="plan-fact__sub"><PickedByDibby /></dd>}
              </div>
              <div className="plan-fact">
                <dt><i className="ri-group-line" aria-hidden="true" /> Going</dt>
                <dd className="plan-fact__main">{plan.capacity !== null ? `${inCount} of ${plan.capacity}` : `${inCount} ${inCount === 1 ? "person" : "people"}`}</dd>
                {(full || spotsLeft !== null || maybes > 0) && (
                  <dd className="plan-fact__sub">
                    {full ? (waitlist ? `Full · ${waitlist} waiting` : "Full, waitlist's open") : spotsLeft !== null ? `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left` : `${maybes} maybe`}
                  </dd>
                )}
              </div>
              <Suspense fallback={null}>
                <WeatherFact plan={plan} />
              </Suspense>
            </dl>
            </div>
            {planActions}
            {dibbyLog}
          </section>
        ) : (
          <article className={`db-card db-plan${cancelled ? "" : " db-card--sticker"}`} aria-labelledby="plan-h">
            <div className="plan-card__top">
              <Badge.Root color={status.tone}>
                <Badge.Icon as="i" className={status.icon} aria-hidden="true" />
                {status.label}
              </Badge.Root>
              {plan.category && (
                <Badge.Root color="faded" variant="lighter">
                  <Badge.Icon as="i" className={categoryIcon(plan.category)} aria-hidden="true" />
                  {plan.category}
                </Badge.Root>
              )}
            </div>
            <div>
              <h1 id="plan-h" className="title-h3 plan-title">{plan.title}</h1>
              {hostedBy && <p className="paragraph-sm muted">{hostedBy}</p>}
            </div>
            {plan.description ? <p className="paragraph-sm plan-desc">{plan.description}</p> : isHost && !cancelled && !wrapped ? <AddDetails save={setDescription.bind(null, slug)} /> : null}
            <ul className="db-plan__facts">
              <li>
                <i className="ri-calendar-line db-icon" aria-hidden="true" /> {when ?? <span className="muted">Time to be decided</span>}
              </li>
              <li>
                <i className="ri-map-pin-line db-icon" aria-hidden="true" />
                <span>
                  {plan.venue_name ? (
                    // A typed-in place's address is only for people in the plan.
                    <>
                      {plan.venue_name}
                      {me && !plan.venue_place_id && plan.venue_address ? <span className="muted"> · {plan.venue_address}</span> : null}
                      {placeByDibby && <span className="muted"> · <PickedByDibby /></span>}
                    </>
                  ) : voteOpen ? (
                    <span className="muted">Up for a vote{plan.area ? ` around ${plan.area}` : ""}</span>
                  ) : (
                    plan.area ?? <span className="muted">Place to be decided</span>
                  )}
                  {!cancelled && !wrapped && (
                    <Suspense fallback={null}>
                      <Weather plan={plan} short />
                    </Suspense>
                  )}
                </span>
              </li>
            </ul>
            {cancelled && (
              <p className="label-sm plan-card__note plan-card__note--off" role="status">
                <i className="ri-close-circle-line db-icon" aria-hidden="true" />
                <span>{`${plan.updated_note ?? "This one's not happening."} Nobody owes anything for it.`}</span>
              </p>
            )}
            {planActions}
            {dibbyLog}
          </article>
        )}

        {/* 2. Your one job. Strangers join; guests answer; hosts are already going. */}
        {!cancelled && !me && (
          <section className="section db-card" aria-labelledby="join-h">
            <h2 id="join-h" className="title-h4">You coming?</h2>
            <JoinForm action={joinPlan.bind(null, slug)} signedIn={view.here.canOrganise} slug={slug} />
            <LinkOpened slug={slug} />
          </section>
        )}

        {me?.role === "cohost" && !cancelled && !wrapped && <CohostCard cantGo={setRsvp.bind(null, slug, "out", undefined)} />}

        {me && (!isHost || me.role === "organiser") && !cancelled && !wrapped && (
          <section className="db-card section" aria-labelledby="rsvp-h">
            {iAmIn && <Once id={`in:${plan.id}:${me.id}`} kind="pop" size={140} colour={me.colour} label="You popped up. You're in." />}
            <RsvpPicker rsvp={me.rsvp ?? null} waitlisted={me.waitlisted} waitlistPlace={waitlistPlace} plusOne={me.plus_one} plusOneName={me.plus_one_name ?? null} plusOnes={plan.plus_ones} setRsvp={setRsvp.bind(null, slug)} setPlusOne={setPlusOne.bind(null, slug)} vibe={plan.vibe} />
            {readOnly && (
              <p className="paragraph-sm muted rsvp-note">
                <i className="ri-eye-line db-icon" aria-hidden="true" /> {readOnly}
              </p>
            )}
            {access?.level === "hidden" && (
              <p className="paragraph-sm muted rsvp-note">
                <i className="ri-eye-off-line db-icon" aria-hidden="true" /> The vote, chat and who&rsquo;s in are hidden while you can&rsquo;t make it.
              </p>
            )}
          </section>
        )}

        {/* A guest with no email: their way back if this browser forgets them. */}
        {me?.guest_id && view.here.guest?.id === me.guest_id && !view.here.organiser && !cancelled && <SaveSpot url={guestRejoinUrl(me.guest_id)} name={me.display_name} />}

        {roll && (roll.canAdd || roll.photos.length > 0) && (
          <div className="db-stack">
            {roll.canAdd && <CameraCard slug={slug} taken={roll.taken} max={roll.max} revealed={roll.revealed} />}
            <PhotoRoll slug={slug} photos={roll.photos} revealed={roll.revealed} remove={removeMyPhoto.bind(null, slug)} report={reportThing.bind(null, slug)} hostRemove={isHost ? hostRemovePhoto.bind(null, slug) : undefined} />
          </div>
        )}

        {isHost && wrap === "ready" && nextStep?.href !== `/p/${slug}/wrap` && (
          <Button.Root asChild size="large" block>
            <a href={`/p/${slug}/wrap`}>
              <i className="ri-flag-line db-icon" aria-hidden="true" />
              Wrap it up: who came?
            </a>
          </Button.Root>
        )}

        {/* After the night: the money and the recap, for people who came. */}
        {wrapped && me?.attended && (billsOn || recapOn) && (
          <section className="wrap-links" aria-label="Afterwards">
            {billsOn && !allSquare && !(plan.no_bills && bills.length === 0) && (
              <a className="db-card db-card--violet section link-card" href={`/p/${slug}/bills`}>
                <strong className="title-h4">Square up</strong>
                <span>
                  {iOwe > 0
                    ? youOwe(plan.vibe, formatAud(iOwe, planCurrency(bills) ?? "AUD"))
                    : owedToMe > 0
                      ? owedToYou(plan.vibe, formatAud(owedToMe, planCurrency(bills) ?? "AUD"))
                      : bills.length === 0
                        ? "Paid for something? Add it and it's split for you."
                        : `${owed.length - open.length} of ${owed.length} settled.`}
                </span>
              </a>
            )}
            {recapOn && (
            <a className={`db-card section link-card recap-teaser${!iAnswered ? " recap-teaser--ask" : ""}`} href={`/p/${slug}/recap`}>
              <span className="subheading-sm eyebrow">The recap</span>
              {recap.length === 0 ? (
                <strong className="title-h4">How was it? Rate {theRecapNoun(plan.starts_at)}.</strong>
              ) : (
                <>
                  <div className="recap-teaser__stats">
                    {avgStars !== null && (
                      <span className="title-h4">
                        {avgStars.toFixed(1)}
                        <i className="ri-star-fill db-icon" aria-hidden="true" />
                      </span>
                    )}
                    {mvpId && <span className="label-md">MVP: {firstName(mvpId)}</span>}
                  </div>
                  {moment && <q className="paragraph-sm recap-teaser__moment">{moment}</q>}
                </>
              )}
              <span className="label-sm recap-teaser__cta">
                {iAnswered ? "See what everyone said" : recap.length ? "Add yours" : "Stars, best moment, MVP"}
                <i className="ri-arrow-right-line db-icon" aria-hidden="true" />
              </span>
            </a>
            )}
            {billsOn && plan.no_bills && bills.length === 0 && (
              <a className="history-link" href={`/p/${slug}/bills?add=1`}>
                <i className="ri-receipt-line db-icon" aria-hidden="true" />
                <span className="label-sm">Paid for something after all?</span>
                <span className="paragraph-sm muted">Add a bill</span>
              </a>
            )}
            {billsOn && allSquare && (
              <a className="history-link" href={`/p/${slug}/bills`}>
                <i className="ri-check-double-line db-icon" aria-hidden="true" />
                <span className="label-sm">Bills · everyone&rsquo;s square</span>
                <span className="paragraph-sm muted">See history</span>
              </a>
            )}
          </section>
        )}
        {wrapped && me && !me.attended && (billsOn || recapOn) && (
          <p className="paragraph-sm muted">
            {billsOn && recapOn ? "The bills and recap are" : billsOn ? "The bills are" : "The recap is"} just for people who came. Catch you at the next one.
          </p>
        )}
        {/* After wrap-up the plan's set, but hosts can still switch the extras. */}
        {wrapped && isHost && (
          <Button.Root asChild mode="ghost" size="small" className="self-start">
            <a href={`/p/${slug}/manage`}>
              <i className="ri-equalizer-line db-icon" aria-hidden="true" />
              Extras
            </a>
          </Button.Root>
        )}

        {!cancelled && access?.level !== "hidden" && (
          <>
            {/* 3. Who's going: faces and counts; tap for everyone. Locked in: everyone, laid out flat. */}
            {onePage ? (
              <WhoRow
                summary={whoSummary}
                faces={ORDER.filter((g) => g !== "out").flatMap((g) =>
                  members
                    .filter((m) => groupOf(m) === g)
                    .map((m) => ({ id: m.id, display_name: m.display_name, colour: m.colour, status: g as WhoFace["status"], you: m.id === me?.id, host: m.role === "organiser" }))
                )}
              >
                {peopleList}
              </WhoRow>
            ) : (
              <details className="db-card who" open={wrapped ? true : undefined}>
                <summary className="who__summary">
                  <span className="who__text">
                    <span className="label-md">{wrapped ? "Who came" : "Who's going"}</span>
                    <span className="paragraph-sm muted">{wrapped ? `${came.length} came` : whoSummary}</span>
                  </span>
                  <MonogramStack people={wrapped ? came : going} max={4} />
                  <i className="ri-arrow-down-s-line db-icon who__chevron" aria-hidden="true" />
                </summary>
                {peopleList}
              </details>
            )}

            {/* The plan's kit (P-ARV-7): its details, the private note and the bring list. People on the plan only. */}
            <KitSection view={view} />

            {/* 4. Decide: only while something's open. */}
            {range && (
              <WhenRange
                range={range}
                me={me ? { id: me.id, display_name: me.display_name, colour: me.colour } : null}
                readOnly={readOnly}
                isHost={isHost}
                actions={{
                  cross: crossDay.bind(null, slug),
                  anyDay: anyDay.bind(null, slug),
                  ...(isHost ? { go: goWithDay.bind(null, slug), end: endRange.bind(null, slug) } : {}),
                }}
              />
            )}
            {showWhen && (
              <WhenWorks
                rangeSetup={isHost && times.length === 0 ? <RangeSetup start={startRange.bind(null, slug)} /> : undefined}
                rows={whenRows}
                bestId={ranked.bestId}
                outOf={counted.size}
                me={me ? { id: me.id, display_name: me.display_name, colour: me.colour } : null}
                readOnly={readOnly}
                isHost={isHost}
                max={MAX_TIMES}
                planTime={plan.starts_at ? isoToLocal(plan.starts_at).slice(11, 16) : null}
                startOpen={askWhen}
                actions={{
                  markFree: markFree.bind(null, slug),
                  ...(isHost ? { add: addTime.bind(null, slug), remove: removeTime.bind(null, slug), go: goWithTime.bind(null, slug) } : {}),
                }}
              />
            )}
            {voteOpen && (
              <section className="section" aria-labelledby="vote-h">
                <div className="section__head">
                  <h2 id="vote-h" className="title-h5">Where to?</h2>
                  <span className="paragraph-sm muted">
                    {voters} of {members.length} voted{plan.vote_deadline ? ` · closes ${formatShort(plan.vote_deadline)}` : ""}
                  </span>
                </div>
                <VoteList
                  rows={voteRows}
                  canVote={Boolean(me)}
                  open
                  vote={vote.bind(null, slug)}
                  add={addOption.bind(null, slug)}
                  remove={me ? removeOption.bind(null, slug) : undefined}
                  canRemoveAll={isHost}
                  meId={me?.id ?? null}
                  readOnly={readOnly}
                  addNote={addPlaceNote(me ?? null)}
                  area={plan.area}
                  askHref={askOn && process.env.ANTHROPIC_API_KEY ? `/p/${slug}/ask` : undefined}
                  decide={isHost ? setPlace.bind(null, slug) : undefined}
                  closes={formatWhen(plan.vote_deadline)}
                  lock={isHost ? lockPlan.bind(null, slug) : undefined}
                  maxPicks={picksAllowed(plan, options.length)}
                />
              </section>
            )}

          </>
        )}

        {me?.guest_id && view.guest && me.guest_id === view.guest.id && (
          <footer className="plan-foot">
            {/* One app prompt at a time, and not while they've still got a vote to make. */}
            {showAppPrompt && <GetTheApp onTap={appInterest.bind(null, slug)} slug={slug} />}
            {!view.organiser && !showAppPrompt && (
              <a className="label-sm" href="/account">
                <i className="ri-smartphone-line db-icon" aria-hidden="true" /> Keep this plan on your other devices
              </a>
            )}
            {me.role === "guest" && (
              <form action={removeMe.bind(null, slug)}>
                <Button.Root mode="ghost" size="small">Remove me from this plan</Button.Root>
              </form>
            )}
          </footer>
        )}
        {plan.status !== "cancelled" && !isHost && (
          <div className="plan-report">
            <ContentMenu
              variant="link"
              triggerText="Report this plan"
              title="This plan"
              label="Report this plan"
              report={reportThing.bind(null, slug, "plan", plan.id) as (r: ReportReason, n: string) => Promise<{ error?: string }>}
            />
          </div>
        )}
      </main>

      {/* 6. Pinned: the plan's next step once it's locked in, otherwise the share button. */}
      {nextStep && (
        <div className="dock">
          <div className="dock__inner">
            <Button.Root asChild size="large" block>
              <a href={nextStep.href}>
                <i className={`${nextStep.icon} db-icon`} aria-hidden="true" />
                {nextStep.label}
              </a>
            </Button.Root>
          </div>
        </div>
      )}
      {me && !cancelled && !wrapped && !lockedView && (
        <div className="dock">
          <div className="dock__inner">
            <ShareButton label={isHost ? "Share to the group chat" : "Share the plan"} {...shareProps} />
          </div>
        </div>
      )}
    </>
  );
}
