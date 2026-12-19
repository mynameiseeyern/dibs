import "../global.css";
import "@/lib/interop";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { useAgeCheck } from "@/lib/age-check";
import { useDibbyFonts } from "@/lib/fonts";
import { usePushSetup } from "@/lib/push";
import { useLatestVersion } from "@/lib/updates";
import { SessionProvider, useSession } from "@/lib/session";
import { ThemeRoot, useColour, useMode } from "@/lib/theme";
import { Toaster } from "@/components/ui/toast";

SplashScreen.preventAutoHideAsync();
// Dibby on the splash is drawn in the same place on the first screen (components/dibby/crew-scene.tsx),
// so a short fade is all the handoff needs: the crew arrive around him.
SplashScreen.setOptions({ fade: true, duration: 250 });

function Screens() {
  const mode = useMode();
  const page = useColour("bg-weak-50");
  const ink = useColour("text-strong-950");
  return (
    <>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          // Every screen draws its own top bar (components/dibby/top-bar.tsx): iOS 26's native bar
          // puts grey glass behind the back button. Swipe-back still works.
          headerShown: false,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: page },
          headerTintColor: ink,
          headerTitle: "",
          contentStyle: { backgroundColor: page },
        }}
      >
        {/* Making a plan: no slide, Dibby hops on from the hello moment (components/dibby/hello.tsx). */}
        <Stack.Screen name="new" options={{ headerShown: false, animation: "none" }} />
        {/* "I paid for something": full screen, comes up from the bottom like making a plan's steps. */}
        <Stack.Screen name="p/[slug]/add-bill" options={{ headerShown: false, presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
        {/* Ask Dibby (P-ARV-8): one request, one answer, full screen like adding a bill. */}
        <Stack.Screen name="p/[slug]/ask" options={{ headerShown: false, presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
        {/* Under 16 by the app store's age signal: no swiping back into the app. */}
        <Stack.Screen name="too-young" options={{ gestureEnabled: false, animation: "fade" }} />
      </Stack>
      <Toaster />
    </>
  );
}

export default function RootLayout() {
  const [fonts] = useDibbyFonts();
  // Starts straight into a new version if one's out, so one launch is enough (lib/updates.ts).
  const latest = useLatestVersion();
  const loaded = fonts && latest;
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);
  if (!loaded) return null;
  return (
    <ThemeRoot>
      <SessionProvider>
        <PushSetup />
        <AgeCheck />
        <Screens />
      </SessionProvider>
    </ThemeRoot>
  );
}

/** Registers this phone for pushes when who's here changes, and opens the plan a tapped notification is about. */
function PushSetup() {
  const { state, hasGuestPass } = useSession();
  usePushSetup(state.status === "signedIn" ? `user:${state.me?.id ?? ""}` : hasGuestPass ? "guest" : state.status);
  return null;
}

/** The app store's age signal, where the law asks for it (lib/age-check.ts). */
function AgeCheck() {
  useAgeCheck();
  return null;
}
