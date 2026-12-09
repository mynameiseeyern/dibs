import type { PlanType, PlanTypeState } from "@dibs/shared/plan-types";
import { call } from "./api";

// Plan types (ARV-45). Kept out of lib/api.ts so this work doesn't clash with it.
const path = (slug: string) => `/api/v1/plans/${encodeURIComponent(slug)}/type`;
export const getPlanType = (slug: string) => call<PlanTypeState>(path(slug));
export const setPlanType = (slug: string, type: PlanType) => call<PlanTypeState>(path(slug), { method: "POST", body: { type } });
