// Updates and feedback (P-ARV-4): the app's calls. Shapes and rules are in @dibs/shared/inbox.
import Constants from "expo-constants";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import type { FeedbackContext, FeedbackKind, FeedbackThread, InboxResponse } from "@dibs/shared/inbox";
import { call } from "./api";

export const INBOX_NAME = "Updates and feedback";

/** What Ee sees with each message, so a bug can be matched to a build. Nothing personal: no device name. */
export function context(screen: string): FeedbackContext {
  return {
    platform: Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : undefined,
    app_version: Constants.expoConfig?.version,
    os: `${Platform.OS} ${Platform.Version}`,
    screen,
  };
}

export const getInbox = () => call<InboxResponse>("/api/v1/inbox");
export const getThread = (id: string) => call<FeedbackThread>(`/api/v1/inbox/${encodeURIComponent(id)}`);
export const markUpdatesRead = () => call<{ ok: true }>("/api/v1/inbox/read", { method: "POST" });

export const sendFeedback = (input: { kind: FeedbackKind; body: string; photos: string[]; reply_to_update?: string | null }) =>
  call<FeedbackThread>("/api/v1/inbox", { method: "POST", body: { ...input, context: context("new feedback") } });

export const sendMessage = (id: string, body: string, photos: string[] = []) =>
  call<FeedbackThread>(`/api/v1/inbox/${encodeURIComponent(id)}`, { method: "POST", body: { body, photos, context: context("thread") } });

/** Uploads one screenshot picked from the library; hands back its path for the message. */
export async function uploadShot(asset: { uri: string; mimeType?: string | null; fileName?: string | null }): Promise<string> {
  const type = asset.mimeType === "image/png" ? "image/png" : "image/jpeg";
  const form = new FormData();
  // React Native's FormData takes a file as { uri, name, type }.
  form.append("photo", { uri: asset.uri, name: asset.fileName ?? (type === "image/png" ? "shot.png" : "shot.jpg"), type } as unknown as Blob);
  return (await call<{ path: string }>("/api/v1/inbox/shots", { method: "POST", body: form })).path;
}

export const shotUrl = (apiUrl: string, path: string) => `${apiUrl}/api/v1/inbox/shots?path=${encodeURIComponent(path)}`;

export type Picked = { uri: string; mimeType?: string | null; fileName?: string | null };

/** Opens the photo library for up to `left` screenshots. No permission prompt: it's the system picker. */
export async function pickShots(left: number): Promise<Picked[]> {
  if (left <= 0) return [];
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images", allowsMultipleSelection: true, selectionLimit: left, quality: 0.7, exif: false });
  return res.canceled ? [] : res.assets.slice(0, left).map((a) => ({ uri: a.uri, mimeType: a.mimeType, fileName: a.fileName }));
}
