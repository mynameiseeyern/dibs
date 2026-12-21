"use server";

import type { AskDibbyAnswer, AskDibbyKind } from "@dibs/shared/api";
import { act, ask } from "@/lib/ask-dibby";

/** The web's Ask Dibby (P-ARV-8): the same request and action as the app's routes. */
export async function askAction(
  slug: string,
  input: { kind: AskDibbyKind; text?: string; refines?: string[]; skip?: string[]; area?: string; near?: { lat: number; lng: number } | null }
): Promise<{ answer?: AskDibbyAnswer; error?: string }> {
  const near = input.near && Number.isFinite(input.near.lat) && Number.isFinite(input.near.lng) ? { lat: input.near.lat, lng: input.near.lng } : null;
  const out = await ask(slug, { ...input, near, ai_consent: true });
  return "error" in out ? { error: out.error } : { answer: out };
}

export async function actAction(
  slug: string,
  input: { action: "add_spots"; place_ids: string[] } | { action: "lock" | "vote"; option_id: string } | { action: "day"; day_source: "times" | "range"; day_ref: string } | { action: "nudge" }
): Promise<{ error?: string }> {
  const out = await act(slug, input);
  return "error" in out ? { error: out.error } : {};
}
