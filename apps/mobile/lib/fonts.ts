import { useFonts } from "expo-font";

/**
 * Every face the type styles name (packages/ui/native/theme.cjs), plus the Remix Icon font.
 * One family, Allo: its static weights for text and numbers, and two title cuts made at display
 * optical size and the title roundness (packages/ui/fonts/Allo/README.md).
 */
export function useDibbyFonts() {
  return useFonts({
    "Allo-Regular": require("@dibs/ui/fonts/Allo/Allo-Regular.otf"),
    "Allo-Medium": require("@dibs/ui/fonts/Allo/Allo-Medium.otf"),
    "Allo-SemiBold": require("@dibs/ui/fonts/Allo/Allo-SemiBold.otf"),
    "Allo-Bold": require("@dibs/ui/fonts/Allo/Allo-Bold.otf"),
    "Allo-ExtraBold": require("@dibs/ui/fonts/Allo/Allo-ExtraBold.otf"),
    "AlloTitle-Bold": require("@dibs/ui/fonts/Allo/AlloTitle-Bold.ttf"),
    "AlloTitle-ExtraBold": require("@dibs/ui/fonts/Allo/AlloTitle-ExtraBold.ttf"),
    // Only the icons the app uses (scripts/build-icons.mjs), not all 3,000.
    remixicon: require("../assets/fonts/remixicon.ttf"),
  });
}
