import type { CrewMemory, FoodPicks, MemoryChange } from "@dibs/shared/crew-memory";
import { call } from "./api";

// What Dibby knows about a crew (ARV-100). Kept out of lib/crews.ts so this work doesn't clash with it.
const path = (id: string) => `/api/v1/crews/${encodeURIComponent(id)}/memory`;
export const getCrewMemory = (id: string) => call<CrewMemory>(path(id));
export const changeCrewMemory = (id: string, body: MemoryChange) => call<CrewMemory>(path(id), { method: "POST", body });
export const setFoodPicks = (id: string, body: FoodPicks) => call<CrewMemory>(path(id), { method: "PUT", body });
