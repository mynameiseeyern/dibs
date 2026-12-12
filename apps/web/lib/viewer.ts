import "server-only";
import { track } from "./events";
import { currentOrganiser, type Organiser } from "./auth";
import { currentGuest } from "./guest";
import { store, type Guest, type Plan, type PlanMember } from "./store";
import { apiHere } from "./api-viewer";
import { crewGate } from "./crew-plans";

export interface PlanView {
  plan: Plan;
  members: PlanMember[];
  /** The person looking at the page, if they're on this plan. */
  me: PlanMember | null;
  organiser: Organiser | null;
  guest: Guest | null;
  isHost: boolean;
  here: Here;
}

export interface Here {
  organiser: Organiser | null;
  guest: Guest | null;
  /** First and last name if we know it, else the email. Null when nobody's here. */
  name: string | null;
  /** Signed in and has a profile (a name), so can organise. */
  canOrganise: boolean;
}

/**
 * Who's on this browser. When someone is signed in, guest plans joined on this browser,
 * or by a guest who asked for a link to their email, move onto their account.
 */
export async function whoIsHere(): Promise<Here> {
  // From the native app: its sign-in or guest pass, not cookies (lib/api-viewer.ts).
  const app = apiHere();
  const [organiser, guest] = app ? [app.organiser, app.guest] : await Promise.all([currentOrganiser(), currentGuest()]);
  if (organiser) {
    try {
      const moved = await store.claimGuests(organiser.id, organiser.email, guest?.id ?? null);
      // A guest's plans moving onto a sign-in is the moment they get an account.
      if (moved > 0) await track({ name: "account_created", userId: organiser.id, guestId: guest?.id ?? null, props: { via: "guest_claim", plans: moved } });
    } catch (e) {
      console.error("[claim guests]", e);
    }
  }
  const profile = organiser ? await store.getProfile(organiser.id) : null;
  const name = profile
    ? `${profile.first_name} ${profile.last_name}`.trim()
    : guest
      ? `${guest.first_name} ${guest.last_name}`.trim()
      : organiser
        ? (organiser.email ?? "You")
        : null;
  return { organiser, guest, name, canOrganise: Boolean(profile) };
}

/** Loads a plan by its link and works out who's looking. Null if the link is wrong or expired. */
export async function loadPlan(slug: string): Promise<PlanView | null> {
  const plan = await store.getPlanBySlug(slug);
  if (!plan) return null;
  // 30 days after the event the link stops working for anyone who isn't in the plan.
  const expired = Boolean(plan.expires_at && Date.parse(plan.expires_at) < Date.now());

  const here = await whoIsHere();
  const { organiser, guest } = here;
  const members = await store.listMembers(plan.id);
  const me =
    members.find((m) => organiser && m.user_id === organiser.id) ?? members.find((m) => guest && m.guest_id === guest.id) ?? null;
  if (expired && !me) return null;
  // Crew-only plans: the crew alone. Anyone else gets what a wrong link gets (ARV-93).
  if (!(await crewGate(plan, { userId: organiser?.id ?? null, onPlan: Boolean(me) })).see) return null;
  return { plan, members, me, organiser, guest, isHost: me?.role === "organiser" || me?.role === "cohost", here };
}
