import type { RepeatRequest, RepeatState } from "@dibs/shared/repeats";
import { call } from "./api";

// Repeating crew plans (ARV-99). Kept out of lib/api.ts so this work doesn't clash with it.
const path = (slug: string) => `/api/v1/plans/${encodeURIComponent(slug)}/repeat`;
export const getRepeat = (slug: string) => call<RepeatState>(path(slug));
export const setRepeat = (slug: string, body: RepeatRequest) => call<RepeatState>(path(slug), { method: "POST", body });
