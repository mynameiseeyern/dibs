"use server";

import { revalidatePath } from "next/cache";
import { FILTERED_NOTE, isFiltered } from "@dibs/shared/moderation";
import {
  BRING_LIST_MAX,
  KIT_FEATURES,
  claimBlock,
  cleanBringItem,
  cleanField,
  cleanPrivateNote,
  fieldMeta,
  isKitFeature,
  isKitField,
  withField,
} from "@dibs/shared/plan-kits";
import { planKits } from "@/lib/plan-kit-store";
import { store } from "@/lib/store";
import { loadPlan, type PlanView } from "@/lib/viewer";

/**
 * Plan kits (P-ARV-7): the bring list (ARV-153), private details (ARV-154) and kit fields (ARV-155).
 * The web page calls these as server actions; the app's routes under /api/v1/plans/:slug/kit call
 * the same ones. Hosts set things up; people going call dibs. Every rule is in @dibs/shared/plan-kits.
 */

type Result = { error?: string };

const firstName = (n: string) => n.split(" ")[0];
import { isHostOf } from "@/lib/plan-kit-view";

async function hostView(slug: string): Promise<PlanView | Result> {
  const view = await loadPlan(slug);
  if (!view?.me || !isHostOf(view)) return { error: "Only hosts can change the plan." };
  if (view.plan.status === "cancelled" || view.plan.status === "wrapped") return { error: "This plan's finished, so it can't be changed." };
  return view;
}
const isView = (v: PlanView | Result): v is PlanView => "plan" in v;

function refresh(slug: string) {
  revalidatePath(`/p/${slug}`);
  revalidatePath(`/p/${slug}/manage`);
}

const say = (view: PlanView, body: string) => store.addMessage({ planId: view.plan.id, memberId: null, kind: "system", body: `${firstName(view.me!.display_name)} ${body}` });

/** Turn the bring list or private details on or off for this plan. Turning one off keeps what's in it. */
export async function setKitFeature(slug: string, feature: string, on: boolean): Promise<Result> {
  const view = await hostView(slug);
  if (!isView(view)) return view;
  if (!isKitFeature(feature)) return { error: "That's not something you can switch." };
  const state = await planKits.get(view.plan.id);
  if (state.features_on.includes(feature) === on) return {};
  const features_on = on ? [...state.features_on, feature] : state.features_on.filter((f) => f !== feature);
  await planKits.set(view.plan.id, { ...state, features_on });
  await say(view, `turned ${on ? "on" : "off"} the ${KIT_FEATURES.find((f) => f.id === feature)!.label.toLowerCase()}.`);
  refresh(slug);
  return {};
}

/** The note only people going see. The chat says it changed, never what it says. */
export async function setPrivateNote(slug: string, raw: string): Promise<Result> {
  const view = await hostView(slug);
  if (!isView(view)) return view;
  const note = cleanPrivateNote(raw);
  if (isFiltered(note)) return { error: FILTERED_NOTE };
  const state = await planKits.get(view.plan.id);
  if (note === state.private_note) return {};
  const features_on = note && !state.features_on.includes("private_details") ? [...state.features_on, "private_details" as const] : state.features_on;
  await planKits.set(view.plan.id, { ...state, private_note: note, features_on });
  await say(view, note ? "updated the private details. Only people going can see them." : "took the private details off.");
  refresh(slug);
  return {};
}

export async function setKitField(slug: string, field: string, raw: string): Promise<Result> {
  const view = await hostView(slug);
  if (!isView(view)) return view;
  if (!isKitField(field)) return { error: "That's not a field on this plan." };
  const clean = cleanField(field, raw);
  if ("error" in clean) return clean;
  if (isFiltered(clean.value)) return { error: FILTERED_NOTE };
  const state = await planKits.get(view.plan.id);
  if ((state.details[field] ?? null) === clean.value) return {};
  await planKits.set(view.plan.id, { ...state, details: withField(state.details, field, clean.value) });
  const label = fieldMeta(field).label.toLowerCase();
  await say(view, clean.value ? `updated the ${label}.` : `took the ${label} off.`);
  refresh(slug);
  return {};
}

export async function addBringItem(slug: string, raw: string): Promise<Result> {
  const view = await hostView(slug);
  if (!isView(view)) return view;
  const label = cleanBringItem(raw);
  if (!label) return { error: "What's needed? Like ice or a speaker." };
  if (isFiltered(label)) return { error: FILTERED_NOTE };
  const items = await planKits.listItems(view.plan.id);
  if (items.length >= BRING_LIST_MAX) return { error: `That's the most a list can hold (${BRING_LIST_MAX}).` };
  if (items.some((i) => i.label.toLowerCase() === label.toLowerCase())) return { error: "That's on the list already." };
  await planKits.addItem(view.plan.id, label);
  const state = await planKits.get(view.plan.id);
  if (!state.features_on.includes("bring_list")) await planKits.set(view.plan.id, { ...state, features_on: [...state.features_on, "bring_list"] });
  refresh(slug);
  return {};
}

export async function removeBringItem(slug: string, itemId: string): Promise<Result> {
  const view = await hostView(slug);
  if (!isView(view)) return view;
  await planKits.removeItem(view.plan.id, itemId);
  refresh(slug);
  return {};
}

/** Call dibs on an item (claim), or drop it. The chat says so, since people plan around it. */
export async function claimBringItem(slug: string, itemId: string, claim: boolean): Promise<Result> {
  const view = await loadPlan(slug);
  if (!view?.me) return { error: "Join the plan first." };
  if (view.plan.status === "cancelled" || view.plan.status === "wrapped") return { error: "This plan's finished." };
  const item = (await planKits.listItems(view.plan.id)).find((i) => i.id === itemId);
  if (!item) return { error: "That's not on the list any more." };
  const blocked = claimBlock({ me: view.me, item, claim });
  if (blocked === "not-going") return { error: "Say you're going to call dibs on something." };
  if (blocked === "taken") return { error: "Someone's already called dibs on that." };
  if (blocked === "not-yours") return { error: "That one's someone else's." };
  if (claim && item.claimed_by === view.me.id) return {};
  if (!claim && !item.claimed_by) return {};
  await planKits.claimItem(view.plan.id, itemId, claim ? view.me.id : null);
  if (claim) await say(view, `called dibs on bringing ${item.label}.`);
  refresh(slug);
  return {};
}
