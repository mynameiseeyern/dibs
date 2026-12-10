import { Share } from "react-native";

// expo-clipboard is a native module, so builds made before it was added (1.3.0 and older, which
// still get OTA updates) don't have it. Load it lazily and fall back to the share sheet there.
let setString: ((text: string) => Promise<boolean>) | null | undefined;
function clipboard() {
  if (setString === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      setString = (require("expo-clipboard") as typeof import("expo-clipboard")).setStringAsync;
    } catch {
      setString = null;
    }
  }
  return setString;
}

/**
 * Copies text straight to the clipboard, so people can flick to their banking app and paste.
 * Returns true if it was copied; false means the share sheet opened instead (an older build).
 */
export async function copyText(text: string): Promise<boolean> {
  const set = clipboard();
  if (set) {
    try {
      await set(text);
      return true;
    } catch {
      // fall through to the share sheet
    }
  }
  await Share.share({ message: text });
  return false;
}
