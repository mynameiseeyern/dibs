import "server-only";
import { claimBlock, fieldMeta, fieldsShown, filledFields, seesPrivateNote, type PlanKitDetail } from "@dibs/shared/plan-kits";
import { planKits } from "./plan-kit-store";
import { loadPlan, type PlanView } from "./viewer";

/**
 * What someone on a plan sees of its kit (P-ARV-7), for the web page and `GET /api/v1/plans/:slug/kit`.
 * Not a server action on purpose: it takes a loaded view, which must never come from a client.
 * The private note goes only to people going and hosts (`seesPrivateNote`).
 */

const firstName = (n: string) => n.split(" ")[0];
export const isHostOf = (v: Pick<PlanView, "me">) => Boolean(v.me && (v.me.role === "organiser" || v.me.role === "cohost"));

export async function kitDetail(slug: string): Promise<PlanKitDetail | null> {
  const view = await loadPlan(slug);
  return view ? kitDetailFor(view) : null;
}

export async function kitDetailFor(view: PlanView): Promise<PlanKitDetail | null> {
  const { plan, me, members } = view;
  if (!me) return null;
  const [state, items] = await Promise.all([planKits.get(plan.id), planKits.listItems(plan.id)]);
  const host = isHostOf(view);
  const sees = seesPrivateNote(me);
  const live = plan.status !== "cancelled" && plan.status !== "wrapped";
  const name = (id: string) => members.find((m) => m.id === id)?.display_name;
  return {
    features_on: state.features_on,
    private_note: sees ? state.private_note : null,
    private_note_hidden: !sees && Boolean(state.private_note),
    details: filledFields(state.details).map((f) => ({ ...f, label: fieldMeta(f.id).label, icon: fieldMeta(f.id).icon })),
    editable_fields:
      host && live
        ? fieldsShown(plan.category, state.details).map((id) => {
            const m = fieldMeta(id);
            return { id, label: m.label, placeholder: m.placeholder, max: m.max, value: state.details[id] ?? "" };
          })
        : [],
    bring: state.features_on.includes("bring_list") || items.length
      ? items.map((i) => {
          const who = i.claimed_by ? name(i.claimed_by) : undefined;
          return { id: i.id, label: i.label, claimed_by: i.claimed_by && who ? { id: i.claimed_by, name: firstName(who) } : null, mine: i.claimed_by === me.id };
        })
      : [],
    can_claim: live && claimBlock({ me, item: { claimed_by: null }, claim: true }) === null,
    is_host: host && live,
  };
}

