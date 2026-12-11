// What's new (P-ARV-4): which updates this phone has already shown as the launch sheet, and the
// installed App Store version (to say "Update on the App Store" when a feature needs a newer build).

import * as Application from "expo-application";
import * as SecureStore from "expo-secure-store";
import * as Updates from "expo-updates";
import { Linking, Platform } from "react-native";

const KEY = "dibs.whatsNewSeen";
const MAX = 20;

export async function seenWhatsNew(): Promise<string[]> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function markWhatsNewSeen(id: string): Promise<void> {
  const list = (await seenWhatsNew()).filter((x) => x !== id);
  list.push(id);
  await SecureStore.setItemAsync(KEY, JSON.stringify(list.slice(-MAX))).catch(
    () => {},
  );
}

/** "1.1.0" on a phone; null in the web preview. */
export const installedVersion = () => Application.nativeApplicationVersion;

const APP_STORE = "itms-apps://apps.apple.com/app/id6838720766";
const PLAY_STORE = "market://details?id=social.dibby.app";

export function openStore() {
  const url = Platform.OS === "android" ? PLAY_STORE : APP_STORE;
  Linking.openURL(url).catch(() =>
    Linking.openURL(
      Platform.OS === "android"
        ? "https://play.google.com/store/apps/details?id=social.dibby.app"
        : "https://apps.apple.com/app/id6838720766",
    ),
  );
}

/**
 * Exactly what this phone is running, for the foot of Updates and for matching a bug to a build:
 * "1.3.0 (42)", plus the over-the-air update and its day when one has been downloaded on top.
 * Null in the web preview.
 */
export function runningVersion(): { version: string; build: string | null; update: { id: string; at: Date | null } | null } | null {
  const version = Application.nativeApplicationVersion;
  if (!version) return null;
  const ota = Updates.isEnabled && !Updates.isEmbeddedLaunch && Updates.updateId ? { id: Updates.updateId.slice(0, 7), at: Updates.createdAt } : null;
  return { version, build: Application.nativeBuildVersion, update: ota };
}
