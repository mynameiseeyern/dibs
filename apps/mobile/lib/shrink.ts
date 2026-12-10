import { requireOptionalNativeModule } from "expo";

// Shrinks a photo on the phone before it's sent, so a receipt is a few hundred KB, not 2 to 5 MB:
// quicker on a weak signal, never near the server's 4.5 MB cap, and quicker for Dibby to read.
//
// expo-image-manipulator is a native module, first in the 1.2.1 build. Updates also reach 1.2.0,
// which doesn't have it, so this checks first and hands the photo back as it is there.

/** Long side, in pixels. Receipt text stays sharp at this size. */
const LONG_SIDE = 2000;
const COMPRESS = 0.7;

/** Whether this build can shrink photos (1.2.1 on). */
export const canShrink = requireOptionalNativeModule("ExpoImageManipulator") != null;

/** The photo at most LONG_SIDE px on its long side, as a JPEG. Falls back to the original if anything goes wrong. */
export async function shrinkPhoto(photo: { uri: string; width?: number; height?: number }): Promise<{ uri: string }> {
  if (!canShrink) return { uri: photo.uri };
  try {
    // Required here, not imported: importing it on a build without the module would crash at start.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ImageManipulator, SaveFormat } = require("expo-image-manipulator") as typeof import("expo-image-manipulator");
    const w = photo.width ?? 0;
    const h = photo.height ?? 0;
    const ctx = ImageManipulator.manipulate(photo.uri);
    if (Math.max(w, h) > LONG_SIDE || !w || !h) ctx.resize(w >= h ? { width: LONG_SIDE } : { height: LONG_SIDE });
    const image = await ctx.renderAsync();
    const saved = await image.saveAsync({ compress: COMPRESS, format: SaveFormat.JPEG });
    return { uri: saved.uri };
  } catch {
    return { uri: photo.uri };
  }
}
