import { apiError, apiGuest, apiJson, apiOrganiser, newApiGuest, readBody, text } from "@/lib/api-auth";
import { checkNewPlan, makePlan, readNewPlan, type Host } from "@/lib/api-create-plan";
import { FILTERED_NOTE, isFiltered } from "@dibs/shared/moderation";
import { BANNED_NOTE, isBanned } from "@/lib/moderation";
import { crewPermissions } from "@dibs/shared/crews";
import { asCrewKind, crewKindDefaults } from "@dibs/shared/crew-kinds";
import { crews } from "@/lib/crews";
import { DEFAULT_TYPE, isPlanType } from "@dibs/shared/plan-types";
import { rememberCategory } from "@dibs/shared/plans";
import { setPlanType } from "@/lib/plan-types";
import { crewBrief } from "@/lib/crew-memory";
import { pushToUsers } from "@/lib/push";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * `POST /api/v1/plans`: make a plan from the phone, no account needed. Like checking out as a
 * guest: signed in, it's yours; holding a guest pass, it's that guest's; otherwise send
 * `first` and `last` and you get a new guest pass back as `guest_token` (keep it in the keychain).
 * → `{ slug, guest_token? }`, or `{ error, field }`.
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  const input = readNewPlan(body);
  const problem = checkNewPlan(input);
  if (problem) return apiJson(problem, 400);
  if (isFiltered(input.title, input.category, input.ask, input.place?.name, input.place?.address, text(body.first, 40), text(body.last, 40))) return apiJson({ error: FILTERED_NOTE, field: "title" }, 400);

  let host: Host;
  let guestToken: string | undefined;
  const me = await apiOrganiser(req);

  // A crew plan (ARV-93): any member of the crew can make one. Unless they say, the crew's kind decides
  // (crew only for most; anyone with the link for work crews).
  const crewId = typeof body.crew_id === "string" && body.crew_id ? body.crew_id : null;
  const crewRow = crewId && me && crewPermissions(await crews.roleIn(crewId, me.id).catch(() => null)).makePlan ? await crews.getCrew(crewId) : null;
  if (crewId && !crewRow) return apiError(me ? "Couldn't find that crew." : "Sign in to make a plan for your crew.", me ? 404 : 401);
  const visibility =
    body.visibility === "link" || body.visibility === "crew" ? body.visibility : crewRow ? crewKindDefaults(asCrewKind(crewRow.kind)).planVisibility : "crew";
  if (me) {
    if (await isBanned(`u:${me.id}`, null)) return apiError(BANNED_NOTE, 403);
    const profile = await store.getProfile(me.id).catch(() => null);
    if (!profile) return apiJson({ error: "Add your name first.", field: "first" }, 400);
    host = { organiserName: `${profile.first_name} ${profile.last_name}`.trim(), organiserUserId: me.id, organiserGuestId: null };
  } else {
    const guest = await apiGuest(req);
    if (guest && (await isBanned(`g:${guest.id}`, null))) return apiError(BANNED_NOTE, 403);
    if (guest) host = { organiserName: `${guest.first_name} ${guest.last_name}`.trim(), organiserUserId: null, organiserGuestId: guest.id };
    else {
      const first = text(body.first, 40);
      const last = text(body.last, 40);
      if (!first) return apiJson({ error: "Add your first name.", field: "first" }, 400);
      const made = await newApiGuest(first, last);
      guestToken = made.token;
      host = { organiserName: `${first} ${last}`.trim(), organiserUserId: null, organiserGuestId: made.guest.id };
    }
  }

  try {
    if (crewRow && input.where === "dibby") input.memory = await crewBrief(crewRow.id);
    const made = await makePlan(input, host);
    if ("error" in made) return apiJson(made, 502);
    // Plan type (ARV-45): one-on-one or hosted set their own defaults. No type: a group plan.
    if (isPlanType(body.type) && body.type !== DEFAULT_TYPE) {
      const made_ = await store.getPlanBySlug(made.slug);
      if (made_) await setPlanType(made_, body.type).catch((e) => console.error("[api create plan] type", e));
    }
    // A made-up category becomes one of their presets, like on the web (afterCreate in app/actions.ts).
    if (me && input.category) {
      const saved = (await store.getProfile(me.id).catch(() => null))?.plan_categories ?? [];
      const next = rememberCategory(saved, input.category);
      if (next.join("\n") !== saved.join("\n")) await store.setSavedCategories(me.id, next).catch((e) => console.error("[api create plan] category", e));
    }
    if (crewRow && me) {
      const plan = await store.getPlanBySlug(made.slug);
      if (plan) {
        await crews.setPlanCrew(plan.id, { crewId: crewRow.id, visibility });
        const others = (await crews.listMembers(crewRow.id)).filter((m) => m.user_id !== me.id && !m.muted).map((m) => m.user_id);
        pushToUsers(store, others, { title: `${crewRow.emoji} ${crewRow.name}`, body: `${host.organiserName.split(" ")[0]} made a plan: ${plan.title}`, url: `/p/${plan.slug}` });
      }
    }
    return apiJson({ slug: made.slug, ...(guestToken ? { guest_token: guestToken } : {}) }, 201);
  } catch (e) {
    console.error("[api create plan]", e);
    return apiError("Couldn't make it just then. Try again in a sec.", 500);
  }
}
