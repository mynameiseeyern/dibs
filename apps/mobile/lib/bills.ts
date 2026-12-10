import * as ImagePicker from "expo-image-picker";
import { canShrink, shrinkPhoto } from "./shrink";
import type { BillsAction, BillsDetail } from "@dibs/shared/bills-api";
import { API_URL, ApiError, authHeaders, call } from "./api";

// Bills in the app: wrap-up, bills, settling up and receipts, through the web's own rules
// (`/api/v1/plans/:slug/bills`). Kept out of lib/api.ts so bills work doesn't clash with it.

const path = (slug: string) => `/api/v1/plans/${encodeURIComponent(slug)}/bills`;
export const getBills = (slug: string) => call<BillsDetail>(path(slug));
export const billsAction = (slug: string, body: BillsAction) => call<BillsDetail>(path(slug), { method: "POST", body });

/** A receipt photo loads as you (people on that bill only): its URL and the sign-in header. */
export async function receiptImage(url: string): Promise<{ uri: string; headers: Record<string, string> }> {
  return { uri: `${API_URL}${url}`, headers: await authHeaders() };
}

// Full-size phone photos at 0.6 came out at 3 to 5 MB, past the server's 4 MB cap (and Vercel's
// 4.5 MB one, which drops the connection, so it read as "Can't reach the internet"). 0.35 keeps a
// receipt readable at well under 2 MB. (Resizing would need a native module, so a new build.)
const PHOTO_QUALITY = 0.35;
const MAX_UPLOAD = 4 * 1024 * 1024;

/** Picks a photo of a receipt from the library (the system picker: no permission prompt). Re-encoded as a JPEG, which drops the GPS. */
export async function pickReceipt(): Promise<{ uri: string } | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images", allowsMultipleSelection: false, quality: canShrink ? 0.9 : PHOTO_QUALITY, exif: false });
  return res.canceled || !res.assets[0] ? null : shrinkPhoto(res.assets[0]);
}

/**
 * Takes a photo of a receipt with the camera (from 1.2.0, the first build with the camera
 * permission). Null if they cancel or say no to the camera.
 */
export async function takeReceipt(): Promise<{ uri: string } | "denied" | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return "denied";
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: "images", quality: canShrink ? 0.9 : PHOTO_QUALITY, exif: false });
  return res.canceled || !res.assets[0] ? null : shrinkPhoto(res.assets[0]);
}

/** Scan a receipt (ARV-33): the photo, what it was for, and whether Dibby may read it. → its id. */
export async function uploadReceipt(slug: string, photo: { uri: string }, opts: { title: string; payid?: string; payMethod?: string; currency?: string; ai: boolean }): Promise<{ id: string; read: boolean }> {
  // Say so before trying, rather than the upload being cut off part way.
  const size = await fetch(photo.uri)
    .then((r) => r.blob())
    .then((b) => b.size)
    .catch(() => 0);
  if (size > MAX_UPLOAD) throw new ApiError("That photo's too big to send. Try again a bit closer, or pick it from your photos.", 413);
  const form = new FormData();
  // React Native's FormData takes a file as { uri, name, type }.
  form.append("photo", { uri: photo.uri, name: "receipt.jpg", type: "image/jpeg" } as unknown as Blob);
  form.append("title", opts.title);
  if (opts.payid) form.append("payid", opts.payid);
  if (opts.payid && opts.payMethod) form.append("pay_method", opts.payMethod);
  if (opts.currency) form.append("currency", opts.currency);
  if (opts.ai) form.append("ai_consent", "1");
  return call<{ id: string; read: boolean }>(`${path(slug)}/receipt`, { method: "POST", body: form });
}
