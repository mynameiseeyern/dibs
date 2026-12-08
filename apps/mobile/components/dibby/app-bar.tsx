// The web's top bar (Wordmark + NavMenu, apps/web/components/NavMenu.tsx) on home, plan pages and
// making a plan. With an account the menu is your initials; without one it's a ⋯. Either way it
// opens the "You" sheet: your crews, your plans, your account (or keeping your plans), small links
// and signing in or out.

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Linking, Pressable, Text, View, useWindowDimensions } from "react-native";
import Constants from "expo-constants";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Avatar from "@/components/ui/avatar";
import * as Button from "@/components/ui/button";
import * as CompactButton from "@/components/ui/compact-button";
import { Icon, type IconName } from "@/components/ui/icon";
import { SheetFrame } from "@/components/ui/sheet";
import type { CrewSummary } from "@dibs/shared/crews";
import { getMyCrews } from "@/lib/crews";
import { cn } from "@/utils/cn";
import { API_URL, getAccount } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Wordmark } from "./brand";

/** Who's on this phone: their name (a guest's too), and whether it's an account. */
function useHere() {
  const { state, hasGuestPass } = useSession();
  const signedIn = state.status === "signedIn";
  const meName = signedIn && state.me?.name ? `${state.me.name.first} ${state.me.name.last}`.trim() : null;
  const [guestName, setGuestName] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (signedIn || !hasGuestPass) return setGuestName(null);
      getAccount()
        .then((a) => setGuestName(a.kind === "guest" ? a.name : null))
        .catch(() => {});
    }, [signedIn, hasGuestPass])
  );
  return { signedIn, name: signedIn ? meName : guestName };
}

export function AppBar({ top = true }: { top?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={top ? { paddingTop: insets.top } : undefined} className="bg-bg-weak-50">
      {/* Same spot as the web's: 16px down, a 44px bar. */}
      <View className="mt-2.5 h-14 flex-row items-center justify-between px-4">
        <Pressable accessibilityRole="link" accessibilityLabel="Dibby, your plans" onPress={() => router.dismissTo("/")} className="active:opacity-70">
          <Wordmark />
        </Pressable>
        <NavMenu />
      </View>
    </View>
  );
}

export function NavMenu() {
  const { signedIn, name } = useHere();
  const [open, setOpen] = useState(false);
  return (
    <>
      {signedIn && name ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`You're ${name}. Menu`} hitSlop={4} onPress={() => setOpen(true)}>
          <Avatar.Root size="40" color="violet" name={name} />
        </Pressable>
      ) : (
        <Button.Root variant="neutral" mode="ghost" iconOnly accessibilityLabel="Menu" onPress={() => setOpen(true)}>
          <Button.Icon name="more-2-fill" />
        </Button.Root>
      )}
      <YouSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/**
 * The "You" sheet: a tall bottom sheet that stops short of the top so Home still shows behind it.
 * Who you are, the big rows (Your crews, Your plans, your account), small links, then signing in or
 * out and the version. The web's version is apps/web/components/NavMenu.tsx: keep the two in step.
 */
function YouSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signedIn, name } = useHere();
  const { state, signOut } = useSession();
  const guest = !signedIn && Boolean(name);
  const email = state.status === "signedIn" ? (state.me?.email ?? null) : null;
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [crews, setCrews] = useState<CrewSummary[] | null>(null);

  useEffect(() => {
    if (!open || !signedIn) return;
    getMyCrews()
      .then((r) => setCrews(r.crews))
      .catch(() => {});
  }, [open, signedIn]);

  const go = (fn: () => void) => {
    onClose();
    fn();
  };
  const web = (path: string) => go(() => Linking.openURL(`${API_URL}${path}`));
  const version = Constants.expoConfig?.version;
  // Tall: from 56px under the status bar to the bottom, less the frame's own padding and handle.
  const minHeight = height - insets.top - 56 - 12 - 5 - 16 - (insets.bottom + 24);

  return (
    <SheetFrame open={open} onClose={onClose}>
      <View style={name ? { minHeight } : undefined}>
        <View className="items-end">
          <CompactButton.Root variant="white" accessibilityLabel="Close" onPress={onClose} className="bg-bg-weak-50">
            <CompactButton.Icon name="close-line" />
          </CompactButton.Root>
        </View>

        <View className="-mt-2 items-center gap-1 pb-6">
          {name ? (
            <>
              <View className="mb-2">
                <Avatar.Root size="80" color="violet" name={name} />
              </View>
              <Text accessibilityRole="header" className="text-center text-title-h4 text-text-strong-950">
                {name}
              </Text>
              {email ? <Text className="text-paragraph-sm text-text-sub-600">{email}</Text> : null}
              {guest ? <Text className="text-paragraph-sm text-text-sub-600">On this phone, no account yet</Text> : null}
            </>
          ) : (
            <Text accessibilityRole="header" className="text-title-h4 text-text-strong-950">
              Hey there
            </Text>
          )}
        </View>

        {name ? (
          <View className="overflow-hidden rounded-lg bg-bg-weak-50">
            {signedIn ? (
              <Row
                icon="group-line"
                label="Your crews"
                a11y={crews && crews.length > 0 ? `Your crews, ${crews.length}` : "Your crews"}
                onPress={() => go(() => router.push(crews && crews.length === 0 ? "/crews/new" : "/crews"))}
                extra={crews && crews.length > 0 ? <EmojiStack crews={crews} /> : null}
              />
            ) : null}
            <Row icon="calendar-event-line" label="Your plans" divider={signedIn} onPress={() => go(() => router.dismissTo("/"))} />
            {signedIn ? <Row icon="user-3-line" label="Your account" divider onPress={() => go(() => router.push("/account"))} /> : null}
            {guest ? <Row icon="mail-line" label="Keep your plans" divider onPress={() => go(() => router.push("/account"))} /> : null}
          </View>
        ) : null}

        <View className="mt-4 px-1">
          <SmallLink label="About Dibby" onPress={() => web("/about")} />
          <SmallLink label="Help and feedback" onPress={() => web("/support")} />
          <SmallLink label="Privacy" onPress={() => web("/privacy")} />
          <SmallLink label="Terms" onPress={() => web("/terms")} />
        </View>

        <View className={cn("items-center gap-3 pt-6", name && "mt-auto")}>
          {signedIn ? (
            <Button.Root
              variant="neutral"
              mode="stroke"
              size="large"
              block
              onPress={() =>
                go(async () => {
                  await signOut();
                  router.dismissTo("/");
                })
              }
            >
              Sign out
            </Button.Root>
          ) : (
            <Button.Root variant="neutral" mode="stroke" size="large" block onPress={() => go(() => router.push("/sign-in"))}>
              Sign in
            </Button.Root>
          )}
          {version ? <Text className="text-paragraph-xs text-text-soft-400">Version {version}</Text> : null}
        </View>
      </View>
    </SheetFrame>
  );
}

/** A big row: icon, title, anything extra, arrow. 64px tall. */
function Row({ icon, label, a11y, divider, extra, onPress }: { icon: IconName; label: string; a11y?: string; divider?: boolean; extra?: ReactNode; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      onPress={onPress}
      className={cn("min-h-16 flex-row items-center gap-3.5 px-4 active:bg-bg-soft-200", divider && "border-t border-stroke-soft-200")}
    >
      <Icon name={icon} className="text-[22px] leading-[24px] text-text-strong-950" />
      <Text className="flex-1 text-title-h5 text-text-strong-950">{label}</Text>
      {extra}
      <Icon name="arrow-right-line" className="text-[20px] leading-[22px] text-text-soft-400" />
    </Pressable>
  );
}

/** Up to three crew emoji, overlapping. */
function EmojiStack({ crews }: { crews: CrewSummary[] }) {
  return (
    <View className="flex-row pl-2.5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {crews.slice(0, 3).map((c) => (
        <View key={c.id} className="-ml-2.5 size-8 items-center justify-center rounded-full border-2 border-bg-weak-50 bg-bg-soft-200">
          <Text className="text-[15px] leading-[20px]">{c.emoji}</Text>
        </View>
      ))}
    </View>
  );
}

function SmallLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} className="min-h-11 justify-center active:opacity-70">
      <Text className="text-label-sm text-text-sub-600">{label}</Text>
    </Pressable>
  );
}
