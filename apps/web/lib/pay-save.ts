import "server-only";
import { decodePay } from "@dibs/shared/pay-methods";
import { missingPay, payFromForm } from "./pay";
import { store } from "./store";
import type { Profile } from "./store/types";

/**
 * Pay details for a new bill or receipt. Whatever they typed wins. For an account it's also saved to
 * their profile, so it's filled in next time and the bill reads it from there; a guest's goes on the
 * bill (their browser remembers it for them). Nothing typed: the one already saved.
 */
export async function payForNew(
  me: { user_id: string | null; display_name: string },
  method: unknown,
  typed: unknown
): Promise<{ payid: string | null; payid_name: string | null } | { error: string }> {
  const profile = me.user_id ? await store.getProfile(me.user_id).catch(() => null) : null;
  const pay = payFromForm(method, typed);
  // Something typed that isn't usable is a mistake to fix, not a reason to quietly use the old one.
  if (!pay && typeof typed === "string" && typed.trim()) return { error: missingPay(method, typed) };
  if (!pay && !profile?.payid) return { error: missingPay(method, typed) };
  if (profile) {
    if (pay && pay !== profile.payid) await rememberPay(profile, pay);
    return { payid: null, payid_name: null };
  }
  return { payid: pay, payid_name: me.display_name };
}

/** Saves (or with null, clears) an account's pay details. The name on it is the account's name. */
export async function rememberPay(profile: Profile, pay: string | null): Promise<void> {
  await store.upsertProfile({ ...profile, payid: pay, payid_name: pay ? `${profile.first_name} ${profile.last_name}`.trim() : null });
}

/** Their own saved pay details, to fill in the field. Only ever sent to the person themselves. */
export const savedPay = (profile: Profile | null | undefined): { method: string; value: string } | null => decodePay(profile?.payid);
