import "server-only";

/**
 * Where to get the app. iPhone: the App Store (live since 1.0.0). Android: Play testing while
 * it's in beta, from an env var so opening or closing it is a Vercel setting, not a deploy:
 *
 *   PLAY_TESTING_URL   https://play.google.com/apps/testing/<package>  (Play internal/closed testing)
 *
 */

/** Dibby's App Store Connect app id (the same as `ascAppId` in apps/mobile/eas.json). */
export const APP_STORE_ID = "6838720766";
export const APP_STORE_URL = `https://apps.apple.com/au/app/id${APP_STORE_ID}`;

/** iPhone always has the App Store; Android has a link only while its Play test is open. */
export function appLinks(): { ios: string; android: string | null } {
  const android = process.env.PLAY_TESTING_URL?.trim() || null;
  return {
    ios: APP_STORE_URL,
    android: android && /^https:\/\/play\.google\.com\//.test(android) ? android : null,
  };
}

export type Device = "ios" | "android" | "desktop";

export function deviceFrom(userAgent: string | null): Device {
  const ua = userAgent ?? "";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/**
 * Where someone was headed before "Get the app": a crew invite or a plan. Kept through /app so
 * that once the app's in, "Open your invite" takes them straight back. Only these two shapes.
 */
export function safeNext(next: string | undefined | null): string | null {
  if (!next) return null;
  return /^\/c\/[A-Za-z0-9_-]{20,64}$/.test(next) || /^\/p\/[A-Za-z0-9]{4,32}$/.test(next) ? next : null;
}

/**
 * The same place in the app, by its own link scheme. A dibby.social link tapped while already on
 * dibby.social stays in Safari (iOS doesn't open the app for same-site taps), so this uses dibby://.
 */
export function inApp(next: string): string {
  return `dibby:/${next}`;
}
