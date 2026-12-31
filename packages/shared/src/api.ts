import type { NextCard } from "./next-card";
import { countIn } from "./plans";
import type { HostBlock } from "./plans";
import type { MonogramColour, Plan, PlanMember, PlanStatus } from "./types";

/**
 * What the native app gets for a plan link (`GET /api/v1/plans/:slug`). The web and the app both
 * read this shape, so a change here is a change to both: add fields, don't rename or remove them,
 * because older app versions stay on people's phones for weeks.
 *
 * Only what the plan page already shows anyone with the link (the same facts as the link
 * preview): never an address, a balance, who owes what, or who's going by name.
 */
export interface PlanSummary {
  slug: string;
  title: string;
  status: PlanStatus;
  /** ISO start time, or null when the day is still being worked out. */
  starts_at: string | null;
  /** How long it runs, in minutes, or null for no end time. Missing on older servers, which can't save one. */
  duration_mins?: number | null;
  /** "Fri 7pm", Sydney time, formatted on the server so the app needn't know the time zone. */
  when: string | null;
  /** The set place's name, or null while it's up for a vote. */
  place: string | null;
  area: string | null;
  category: string | null;
  description: string | null;
  /** Going, counting plus-ones, not counting the waitlist. */
  going: number;
  /** Spots, or null for an open plan. */
  capacity: number | null;
  /** The place is still up for a vote. */
  voting: boolean;
  /** The message to share, link included, worded for where the plan's at (share-text.ts). Missing on lists and older servers. */
  share_text?: string;
}

export const API_VERSION = 1;

export function toPlanSummary(plan: Plan, members: readonly PlanMember[], when: string | null): PlanSummary {
  const voting = plan.status === "voting" && !plan.venue_name;
  return {
    slug: plan.slug,
    title: plan.title,
    status: plan.status,
    starts_at: plan.starts_at,
    duration_mins: plan.duration_mins ?? null,
    when,
    place: voting ? null : plan.venue_name,
    area: plan.area,
    category: plan.category,
    description: plan.description,
    going: countIn(members),
    capacity: plan.capacity,
    voting,
  };
}

/**
 * Sign-in on the phone. The app never holds a Supabase key: it asks the web app to email a
 * code (`POST /api/v1/auth/code`), swaps the code for a session (`POST /api/v1/auth/verify`)
 * and keeps it fresh (`POST /api/v1/auth/refresh`). Every other call sends
 * `Authorization: Bearer <access_token>`.
 */
export interface AuthSession {
  access_token: string;
  refresh_token: string;
  /** Unix seconds. Refresh a minute or so before. */
  expires_at: number;
}

/** `GET /api/v1/me`. `name` is null until they've told us it (a new account). */
export interface Me {
  id: string;
  email: string | null;
  name: { first: string; last: string } | null;
  /** Categories they've made up, newest first: shown as presets when they make a plan. Missing on older servers. */
  saved_categories?: string[];
  /** How people pay them back (`@dibs/shared/pay-methods`), or null. Missing on older servers. */
  pay?: { method: string; value: string } | null;
}

/** `GET /api/v1/me/account`: what the web's /account shows, for whoever's on this phone. */
export interface AccountInfo {
  /** account: signed in. guest: made or joined plans without one. none: neither yet. */
  kind: "account" | "guest" | "none";
  /** "Ee Ng", or null before the name step / for nobody. */
  name: string | null;
  email: string | null;
  /** Lifetime card roulette record, across every plan; null if they've never been in a spin. */
  record: { played: number; lost: number; paid: string } | null;
  /** Accounts only: beta update emails on or off. Change with `PUT { beta_updates }`. */
  beta_updates: boolean | null;
  /** Accounts only: the private calendar subscription link. Reset with `POST /api/v1/me/calendar`. */
  calendar_url: string | null;
}

/** A row on the phone's home screen (`GET /api/v1/me/plans`): your plans, with your answer. */
export interface MyPlan extends PlanSummary {
  /** Your answer on this plan. */
  rsvp: PlanMember["rsvp"];
  waitlisted: boolean;
  host: boolean;
  /** "Hosting", "Co-hosting" or "Going": the web's row label. */
  role_label?: string;
  /** The web's status chip text, e.g. "Voting · closes Thu 6:15am". */
  status_label?: string;
  /** Faces for the row (people in, not the waitlist), first five or so. */
  faces?: { name: string; colour: PlanMember["colour"] }[];
  /** The one thing to do next ("Wrap it up: who came?", "You owe $12."), or null. */
  nudge?: string | null;
  /** The plan's crew, when you may see which (ARV-97): for the label and the crew filter. */
  crew?: { id: string; name: string; emoji: string } | null;
}

export function toMyPlan(plan: Plan, members: readonly PlanMember[], me: PlanMember, when: string | null): MyPlan {
  return {
    ...toPlanSummary(plan, members, when),
    rsvp: me.rsvp,
    waitlisted: me.waitlisted,
    host: me.role === "organiser" || me.role === "cohost",
  };
}

/** Error body every /api/v1 route sends: `{ error }`, copy that's fine to show as is. */
export interface ApiError {
  error: string;
}

/** `GET /api/v1/me/plans`. `claimed`: how many guest plans just moved onto the account (signed in only). */
export interface MyPlans {
  upcoming: MyPlan[];
  past: MyPlan[];
  /** Past plans with money still out or waiting to be wrapped up: the web's "To sort out". */
  sort_out?: MyPlan[];
  claimed?: number;
}

/** `POST /api/v1/plans`. One question a screen in the app, all sent together at the end. */
export interface NewPlanRequest {
  /** Blank: the server names it from the kind, time and place, or Dibby does if Dibby's finding spots. */
  title: string;
  /** Make it for a crew you're in (ARV-93). Accounts only. */
  crew_id?: string | null;
  /** Crew plans: "crew" (the default) for the crew alone, "link" for anyone with the link. */
  visibility?: "crew" | "link";
  /** Who it's for (ARV-45): sets the plan's defaults. Missing: a group plan. */
  type?: "one_on_one" | "group" | "hosted";
  category?: string | null;
  /** "2026-11-14" and "19:00", Sydney wall clock. */
  date?: string | null;
  time?: string | null;
  /** How long it runs, in minutes. */
  duration_mins?: number | null;
  where: "vote" | "place" | "dibby";
  /** Typed in (name, optional address), or picked from the map (place_id, which the server checks). */
  place?: { name: string; address?: string | null; place_id?: string | null } | null;
  ask?: string;
  spend?: 1 | 2 | 3 | null;
  /** Where the organiser is, rounded to ~100m, so Dibby searches near them. Only a search bias: never saved, never sent to the AI. */
  near?: { lat: number; lng: number } | null;
  /** Required for `where: "dibby"`: they said yes to sending this to the AI provider. */
  ai_consent?: boolean;
  /** "Roughly where? (optional)" when the crew votes: "Surry Hills". */
  area?: string | null;
  /** Only for someone with no account and no guest pass yet. */
  first?: string;
  last?: string;
}

/** `guest_token`: a new guest pass, sent back as `X-Dibby-Guest` from then on. */
export interface NewPlanResponse {
  slug: string;
  guest_token?: string;
}

/** Someone on the plan, in the app's who's going list. */
export interface PlanPerson {
  /** Their spot on the plan, for Report or block (long-press). Missing from older servers. */
  id?: string;
  name: string;
  /** The organiser or a co-host; `role` says which. */
  host: boolean;
  /** Missing on older servers. */
  role?: PlanMember["role"];
  /** With `me.can_set_hosts`: why they can't help run it, or null when they can. */
  host_block?: HostBlock | null;
  /** Their answer. Missing on older servers. */
  rsvp?: PlanMember["rsvp"];
  waitlisted: boolean;
  colour: MonogramColour;
}

/**
 * `GET /api/v1/plans/:slug/view`: the plan as the person asking sees it (sign-in or guest pass).
 * Follows the web's rules: can't-go sees no votes, chat or who's in; maybes, the waitlist and
 * people who haven't replied read along; a typed-in place's address is for people in the plan.
 */
export interface PlanDetail {
  plan: PlanSummary;
  /** The plan's crew, if it has one and you may see which (ARV-93). */
  crew?: { id: string; name: string; emoji: string; /** You're in it, so it can open the crew. */ member?: boolean } | null;
  /** Crew plans only: "crew" for the crew alone, "link" for anyone with the link. Null for other plans. */
  visibility?: "crew" | "link" | null;
  /** Hosts, on a plan with no crew: the same people as your other plans, so "Turn this into a crew?" (ARV-96). */
  crew_suggestion?: { key: string; people: { user_id: string; name: string }[] } | null;
  /** The organiser's first name, for "Hosted by Ee". */
  host_name?: string | null;
  /** Google Maps directions to the set place (a typed-in address only for people in the plan). */
  directions?: string | null;
  /** A typed-in place's address (people in the plan only), shown under its name. */
  address?: string | null;
  /** The painted scene a host picked (scenes.ts). Null: it matches the plan. Missing on older servers. */
  scene?: string | null;
  /** The set place is one Dibby put forward: "Picked by Dibby" under it. Missing on older servers. */
  place_by_dibby?: boolean;
  /** The one thing to do next, as a card (next-card.ts). Null: nothing. Missing on older servers. */
  next?: NextCard | null;
  /** An .ics for the plan (people in the plan, locked in with a time): opening it adds it to the calendar. */
  calendar?: string | null;
  /** With `calendar`: the plan on Google's and Outlook's own add-event pages, for people who don't use the phone's calendar. */
  calendar_links?: { google: string; outlook: string; office: string } | null;
  /** New chat messages since this person last opened the chat. */
  unread?: number;
  /** What Dibby did here from Ask Dibby, newest first, at most three (P-ARV-8). People in the chat only. Missing on older servers. */
  dibby_log?: { id: string; line: string; at: string }[];
  /** You can ask Dibby here (going or a host, with an account). Missing on older servers. */
  can_ask_dibby?: boolean;
  /** Null: not in the plan yet (show join). */
  me: {
    name: string;
    rsvp: PlanMember["rsvp"];
    waitlisted: boolean;
    host: boolean;
    /** full: vote and chat. read: see it, can't act (`note` says why). hidden: said can't go. */
    access: "full" | "read" | "hidden";
    note: string | null;
    /** Chat needs an account (guests read along). Older apps' composer; since Activity (ARV-172) the server only takes notes from hosts. */
    canPost: boolean;
    /** Activity (ARV-172): you can post a note (the organiser or a co-host, with an account). Everyone else gets the group chat hand-off. Missing on older servers. */
    can_note?: boolean;
    /** You're the organiser, not a co-host, and the plan's still on: you can make co-hosts and hand it over (`POST …/host`). Missing on older servers. */
    can_set_hosts?: boolean;
    /** You're a co-host, and the plan's still on: you can say you can't go, which ends co-hosting. Missing on older servers. */
    can_step_down?: boolean;
    /** You answer going, maybe or can't go: everyone but co-hosts, the organiser included. Missing on older servers, where hosts didn't. */
    can_rsvp?: boolean;
  } | null;
  /** The organiser can delete it for good: it's theirs alone, no bills (`DELETE /api/v1/plans/:slug`). Otherwise they call it off. */
  can_delete?: boolean;
  /** Who's going, for people in the plan who can see it. */
  going: PlanPerson[] | null;
  /** Once it's wrapped: first names of who came, for people who can see who's going. Missing on older servers. */
  came?: string[] | null;
  /** With `me.can_set_hosts`: everyone on it who isn't going (maybe, not answered, can't go), so the organiser can change their answer (`POST …/members/:id/rsvp`). Missing on older servers. */
  others?: PlanPerson[];
  vote: {
    open: boolean;
    maxPicks: number;
    options: {
      id: string;
      label: string;
      note: string | null;
      votes: number;
      mine: boolean;
      /** Google's ID for a business picked on the map; null for one typed in. Load its card from `GET /api/v1/places/:id`. */
      place_id?: string | null;
      /** Dibby put this one on the vote: "Picked by Dibby". Missing on older servers. */
      by_dibby?: boolean;
    }[];
    /** How many have voted, out of how many can ("2 of 4 voted"). */
    voters?: number;
    members?: number;
    /** "Thu 7pm", when the vote closes on its own; null when there's no deadline. */
    closes?: string | null;
  } | null;
  /**
   * "Which day works?" (ARV-21), while it's open: days the host put up, who's free on each.
   * Missing or null: no poll (and older servers). Same rules as the web's WhenWorks.
   */
  /**
   * Bills and wrap-up in the app: what the plan screen offers. `wrap`: hosts can say who came
   * ("ready" once it's started, "early" before, "done" after). `open`: you came and bills are on,
   * so the bills screen has something for you. `line`: "You owe $12." or similar. Missing on
   * servers from before bills came to the app.
   */
  bills?: {
    wrap: "ready" | "early" | "done" | null;
    open: boolean;
    line: string | null;
    /** For the plan page's Bill card: what you owe or are owed, written out, and how many shares are settled. Only with `open`, once there are bills. Missing on older servers. */
    card?: { mine: string | null; to_me: string | null; settled: number; total: number } | null;
  } | null;
  when?: {
    days: {
      id: string;
      /** "Sat 13 Dec", or "Sat 13 Dec · 7:00 pm" for an older poll's day and time. */
      label: string;
      /** "Sat 13 Dec" or "Sat 7pm", for "Set Sat 13 Dec, 7pm". */
      short: string;
      /** The whole day, Sydney midnight to midnight, as ISO instants: for the phone's free/busy. */
      day_start: string;
      day_end: string;
      /** The plan's time on that day (two hours, like the invite), when it has one. */
      slot_start: string | null;
      slot_end: string | null;
      /** A whole day: going with it needs a time unless the plan has one. */
      whole_day: boolean;
      free: { id: string; name: string; colour: MonogramColour }[];
      mine: boolean;
    }[];
    /** The day most people can do, if anyone's ticked. */
    best_id: string | null;
    /** How many can tick (going, and hosts). */
    out_of: number;
    /** Up to this many days. */
    max: number;
    /** The plan's time of day ("19:00"), if it has one: going with a day keeps it. */
    plan_time: string | null;
  } | null;
  /**
   * "Which day works?" over a date range (ARV-87): every day's fine until crossed out. When this
   * is set, `when` has no days. Missing or null: no range (and older servers).
   */
  when_range?: WhenRangeDetail | null;
  chat: {
    messages: {
      id: string;
      kind: "text" | "dibby" | "system";
      body: string;
      author: string | null;
      colour: MonogramColour | null;
      mine: boolean;
      at: string;
      /** Reactions on it, in the web's order (👍 ❤️ 😂 🎉), only the ones someone's used. */
      reactions?: { emoji: string; count: number; mine: boolean }[];
      /** Dibby set up another plan from this chat: its slug, for an Open button. `body` leaves the link line out. */
      plan_link?: string | null;
      /**
       * A new plan Dibby drafted, waiting on this person (they asked). Nothing's made or anyone
       * invited until they answer: `POST /api/v1/plans/:slug/dibby/:messageId { action: "make" | "skip" }`.
       */
      confirm?: { title: string; facts: string } | null;
      /** How many of Dibby's places on the vote this person can take back off (`action: "undo"`). 0 when they can't. */
      undo?: number;
      /**
       * The places Dibby put on the vote with this message, shown as tiles under it (the web's
       * PlaceTiles). Load each card from `GET /api/v1/places/:id`. Empty once they're undone.
       */
      places?: { place_id: string; name: string; on_vote: boolean }[];
    }[];
    /** The line pinned at the top: "Housewarming · Sat, 28 Nov · 11:00 am · Unit 23 · 7 going". */
    summary?: string;
    /** This person muted Dibby's nudges in this chat (the bell). Null once the plan's wrapped (no bell). */
    muted?: boolean | null;
    /** The reactions anyone can add, when this person can react (an account, not read only). */
    react?: string[];
  } | null;
}

/** `GET /api/v1/places/:id`: a business's card, the app's version of the web's PlaceCard. */
export interface PlaceInfo {
  place_id: string;
  name: string;
  address: string | null;
  /** "Thai restaurant". */
  kind: string | null;
  rating: number | null;
  ratings: number | null;
  /** 1 to 4 ($ to $$$$), when Google knows it. */
  price: number | null;
  open_now: boolean | null;
  /** A short-lived photo URL from Google (no key in it), and who took it: show "Photo: <name>". */
  photo: { uri: string; by: string | null } | null;
  maps_url: string;
  /** With `?full=1` (the place sheet, like the web's Google panel): up to 10 photos, each with who took it. */
  photos?: { uri: string; by: string | null }[];
  /** "Monday: 11:30 am – 9:00 pm", a line a day. */
  hours?: string[] | null;
  website?: string | null;
  phone?: string | null;
  /** Google's one-line summary of the place. */
  summary?: string | null;
  reviews?: { author: string; rating: number | null; text: string; when: string | null }[];
}

/** `GET /api/v1/places?q=` (with `lat`/`lng` or `area`): businesses to pick from, like the web's map picker. */
export interface PlaceHit {
  place_id: string;
  name: string;
  address: string | null;
  kind: string | null;
  rating: number | null;
}

/** `POST /api/v1/plans/:slug/join` → maybe a new guest pass, like making a plan. */
export interface JoinResponse {
  guest_token?: string;
}

/**
 * `GET /api/v1/plans/:slug/edit`: everything the app's Edit plan screen shows, hosts only. The
 * same values the web's /p/:slug/manage gets.
 */
/** `POST /api/v1/plans/:slug/dibby/:messageId`: answer Dibby's confirm card, or undo its places. */
export interface DibbyActionRequest {
  action: "make" | "skip" | "undo";
}

export interface PlanEditState {
  status: "voting" | "locked" | "wrapped" | "cancelled";
  title: string;
  category: string | null;
  description: string | null;
  /** The painted scene they picked. Null: it matches the plan. Missing on older servers, which can't change it. */
  scene?: string | null;
  /** Category suggestions: the organiser's own, then the defaults. */
  categories: string[];
  /** Extras switched off on this plan (chat, photos, bills, recap). */
  extras_off: string[];
  starts_at: string | null;
  /** Minutes, or null for no end time. Missing on older servers, which can't change it. */
  duration_mins?: number | null;
  /** "Fri 22 Nov, 7pm", or null while it's to be decided. */
  when_label: string | null;
  vote_deadline: string | null;
  deadline_label: string | null;
  venue: string | null;
  area: string | null;
  option_count: number;
  /** Null: open, no limit. */
  capacity: number | null;
  going: number;
  plus_ones: boolean;
  multi_vote: boolean;
  vibe: "chill" | "extra" | "straight";
  volume: "quiet" | "normal" | "loud";
  /** Locked but not started: it can be wrapped up early, on the web for now. */
  wrap_early: boolean;
}

/**
 * `POST /api/v1/plans/:slug/edit`: one change at a time, through the same rules as the web's Edit.
 * `when` and `vote_deadline` are Sydney wall clock, "YYYY-MM-DDTHH:mm" ("" clears `when`).
 */
export type PlanEditRequest =
  | { field: "title" | "category" | "description" | "area"; value: string }
  | { field: "when" | "vote_deadline"; value: string }
  /** A `SceneId`, or "" to match the plan. */
  | { field: "scene"; value: string }
  /** Minutes; null for no end time. */
  | { field: "duration"; value: number | null }
  | { field: "capacity"; value: number | null }
  | { field: "plus_ones" | "multi_vote"; value: boolean }
  | { field: "extra"; value: { extra: string; on: boolean } }
  | { field: "place"; value: { place_id: string } | { name: string; address?: string } }
  | { field: "open_vote" | "cancel" }
  | { field: "vibe"; value: "chill" | "extra" | "straight" }
  | { field: "volume"; value: "quiet" | "normal" | "loud" };

/** Hosts' answer to an edit: the plan as the app shows it, and the edit screen's fresh values. */
export interface PlanEditResult {
  detail: PlanDetail;
  state: PlanEditState | null;
  /** After a category change: what the new kind's kit turned on (ARV-156), for a toast. */
  turned_on?: string[];
}

/** `PlanDetail.when_range`: a "Which day works?" range and who's crossed out what (ARV-87). */
export interface WhenRangeDetail {
  /** "YYYY-MM-DD", Sydney. */
  first_day: string;
  last_day: string;
  /** Every day from today to the end of the range, in order. */
  days: {
    /** "YYYY-MM-DD". */
    day: string;
    /** "Sat 13 Dec". */
    label: string;
    /** "Sat", "13", "Dec": for a calendar grid. */
    weekday: string;
    date: string;
    month: string;
    /** The whole day, Sydney midnight to midnight, as ISO instants: for the phone's free/busy. */
    day_start: string;
    day_end: string;
    /** The plan's time on that day (two hours, like the invite), when it has one. */
    slot_start: string | null;
    slot_end: string | null;
    /** People (going, and hosts) who've crossed it out. */
    out: { id: string; name: string; colour: MonogramColour }[];
    /** You've crossed it out. */
    mine: boolean;
  }[];
  /** Up to three days with the fewest out, best first. Empty until someone's answered. */
  best: { day: string; label: string; note: string; out: number }[];
  /** You've answered (crossed something out, or said any day works). */
  answered: boolean;
  /** How many can answer (going, and hosts), and how many have. */
  out_of: number;
  answered_count: number;
  /** The plan's time of day ("19:00"), if it has one: going with a day keeps it. */
  plan_time: string | null;
}

// ---------- Ask Dibby (P-ARV-8) ----------

/**
 * `POST /api/v1/plans/:slug/ask { kind, text?, refines?, skip?, near?, ai_consent }`: one request
 * to Dibby. Nothing is posted anywhere: the answer comes back for the ask screen, and only the
 * action (`POST …/ask/act`) changes the plan.
 */
export interface AskDibbyAnswer {
  /** Everything after "catch_up" only reaches clients that asked for the menu with `?v=2` (ARV-166). */
  kind: "spots" | "pick" | "catch_up" | "know" | "share" | "day" | "nudge" | "next" | "answer";
  /** Dibby's line, one or two short sentences. */
  line: string;
  /** spots: real places from Google (load cards with `GET /api/v1/places/:id`). */
  places?: { place_id: string; name: string; address: string | null }[];
  /** pick: the option on the vote Dibby picked. */
  pick?: { option_id: string; label: string; place_id: string | null } | null;
  /** day: the day Dibby picked. `ref` is the day option's id ("times") or the day, YYYY-MM-DD ("range"). */
  day?: { source: "times" | "range"; ref: string; label: string } | null;
  /**
   * next: what to start the next plan with, for make-a-plan (the app's `/new?place_id=&place_name=&crew=`,
   * the web's `/new?q=&place_id=&place_name=`). Nothing's made until they finish making the plan.
   */
  next?: { title: string; place_id: string | null; place_name: string | null; crew_id: string | null } | null;
  /** know: the essentials, one per row. day: the best days. nudge: who hasn't said. `icon` is a Remix Icon name without the `ri-` prefix. */
  facts?: { icon: string; text: string; sub: string | null }[];
  /** know: a Google Maps link to the place, when it has one. */
  directions?: string | null;
  /** share, nudge: the message to drop in the group chat, and the plan link that goes with it. */
  message?: { text: string; url: string } | null;
  /**
   * The main action, if there is one: what the button does and says. Missing when you can't take it.
   * "share" and "next" are handled on the device (share sheet or copy; opening make-a-plan) and never post to `/ask/act`.
   */
  action?: { kind: "add_spots" | "lock" | "vote" | "share" | "day" | "nudge" | "next"; label: string } | null;
  /** Refine chips to show under the answer. */
  refines: ("cheaper" | "closer" | "different" | "again" | "shorter" | "funnier" | "next" | "same_spot" | "somewhere_new")[];
  /** Dibby needs one thing first (where to look): pick a chip, and the same request runs again with it. */
  question?: { text: string; chips: string[] } | null;
}

/**
 * What a client sends to `POST /api/v1/plans/:slug/ask`: one of the menu's kinds, or "auto" with
 * `text` for whatever someone typed (v2 clients), which Dibby routes to a request or answers.
 */
export type AskDibbyKind = AskDibbyAnswer["kind"] | "auto";

/**
 * `GET /api/v1/plans/:slug/ask`: what to offer on the ask screen. `can_ask` false: show why.
 * Add `?v=2` to be offered the requests from ARV-166 on ("know", "share", "day", "nudge", "next"); without it, only the first three.
 */
export interface AskDibbyMenu {
  can_ask: boolean;
  note: string | null;
  asks: { kind: AskDibbyAnswer["kind"]; label: string; hint: string }[];
}
