import type { KitFeature, KitField, PlanKitDetail } from "@dibs/shared/plan-kits";
import { call } from "./api";

// Plan kits (P-ARV-7): the bring list, private details and kit fields. GET /api/v1/plans/:slug/kit
// is only for people on the plan; every POST runs the web's own kit actions and returns the fresh kit.
const kit = (slug: string) => `/api/v1/plans/${encodeURIComponent(slug)}/kit`;
const act = (slug: string, body: Record<string, unknown>) => call<PlanKitDetail>(kit(slug), { method: "POST", body });

export const getKit = (slug: string) => call<PlanKitDetail>(kit(slug));
export const setKitFeature = (slug: string, feature: KitFeature, on: boolean) => act(slug, { action: "feature", feature, on });
export const setPrivateNote = (slug: string, value: string) => act(slug, { action: "private_note", value });
export const setKitField = (slug: string, field: KitField, value: string) => act(slug, { action: "field", field, value });
export const addBringItem = (slug: string, label: string) => act(slug, { action: "add", label });
export const removeBringItem = (slug: string, id: string) => act(slug, { action: "remove", id });
export const claimBringItem = (slug: string, id: string, claim: boolean) => act(slug, { action: "claim", id, claim });
