import type { CrewHistory } from "@dibs/shared/crew-history";
import { call } from "./api";

// A crew's stats and Places we've been (ARV-102, ARV-103). Kept out of lib/crews.ts so this work doesn't clash with it.
export const getCrewHistory = (id: string) => call<CrewHistory>(`/api/v1/crews/${encodeURIComponent(id)}/history`);
