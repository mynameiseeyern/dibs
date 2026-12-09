// What's new (P-ARV-4): which updates this phone has already shown as the launch sheet, and the
// installed App Store version (to say "Update on the App Store" when a feature needs a newer build).

import * as Application from "expo-application";
import * as SecureStore from "expo-secure-store";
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
