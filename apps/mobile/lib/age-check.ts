import { useEffect } from "react";
import { Platform } from "react-native";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";

/**
 * The app store's age signal (Texas's App Store Accountability Act since June 2026, California's
 * Digital Age Assurance Act from 1 Jan 2027, Utah and Louisiana in 2027). Dibby is 16+, so where
 * the law applies to this Apple Account we ask Apple for the person's age range and keep under-16s
 * out. Everywhere else nothing is asked: the 16+ line under every sign-up (AgreeLine) stands.
 *
 * Apple's Declared Age Range for now. Android's Play Age Signals goes in with the Android launch.
 * The module is loaded lazily, so an update that reaches a build without it just skips the check.
 */

const KEY = "dibs.ageOk";
export const MIN_AGE = 16;

export type AgeResult = "ok" | "under" | "unknown";

/** Turns Apple's range into a decision. Only a range that's wholly under 16 keeps someone out. */
export function decide(r: { lowerBound: number | null; upperBound: number | null }): AgeResult {
  if (r.upperBound != null && r.upperBound < MIN_AGE) return "under";
  if (r.lowerBound != null && r.lowerBound >= MIN_AGE) return "ok";
  return "unknown";
}

export async function checkAge(): Promise<AgeResult> {
  if (Platform.OS !== "ios") return "unknown";
  if ((await SecureStore.getItemAsync(KEY).catch(() => null)) === "1") return "ok";
  try {
    const AgeRange = await import("expo-age-range");
    // Only where the law applies to this account (iOS 26.2+). Unknown or older iOS: don't ask.
    if ((await AgeRange.isEligibleForAgeFeaturesAsync().catch(() => null)) !== true) return "unknown";
    const result = decide(await AgeRange.requestAgeRangeAsync({ threshold1: MIN_AGE, threshold2: 18 }));
    if (result === "ok") await SecureStore.setItemAsync(KEY, "1").catch(() => {});
    return result;
  } catch {
    // Declined, no Apple Account, or no native module in this build: the 16+ agreement stands.
    return "unknown";
  }
}

/** Runs the check once per launch and sends under-16s to the too-young screen. */
export function useAgeCheck() {
  useEffect(() => {
    let live = true;
    checkAge().then((r) => {
      if (live && r === "under") router.replace("/too-young");
    });
    return () => {
      live = false;
    };
  }, []);
}
