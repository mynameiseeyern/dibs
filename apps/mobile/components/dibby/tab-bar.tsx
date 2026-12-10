// The bar at the bottom of the three top-level screens: Plans, Crews and You (app/(tabs)). Only with
// an account: a guest has no crews and no account, so they get home on its own, as before. Plan
// screens are pushed over the tabs, so the bar never sits under a plan's own pinned action.
//
// Drawn by us, not iOS's: Expo Router's JS tabs, so it matches the rest of the app (Allo labels,
// Remix icons, our colours) and changes go out as updates.

import type { ComponentProps } from "react";
import { Pressable, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import type { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/ui/icon";
import { useSession } from "@/lib/session";
import { cn } from "@/utils/cn";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const TABS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  index: { label: "Plans", icon: "calendar-event-line", active: "calendar-event-fill" },
  crews: { label: "Crews", icon: "group-line", active: "group-fill" },
  account: { label: "You", icon: "user-3-line", active: "user-3-fill" },
};

/** Whether the tab bar shows: signed in. Tab screens leave the bottom safe area to it when it does. */
export function useTabBar(): boolean {
  const { state } = useSession();
  return state.status === "signedIn";
}

export function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const shown = useTabBar();
  const insets = useSafeAreaInsets();
  if (!shown) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={{ paddingBottom: Math.max(insets.bottom, 8) }}
      className="flex-row border-t border-stroke-soft-200 bg-bg-white-0 px-2 pt-1.5"
    >
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === i;
        const onPress = () => {
          const e = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (focused || e.defaultPrevented) return;
          Haptics.selectionAsync().catch(() => {});
          navigateToTab(route.key);
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tab.label}
            onPress={onPress}
            onLongPress={() => emitter.emit({ type: "tabLongPress", target: route.key })}
            className="min-h-11 flex-1 items-center justify-center gap-0.5 active:opacity-70"
          >
            <Icon
              name={focused ? tab.active : tab.icon}
              className={cn("text-[24px] leading-[26px]", focused ? "text-primary-base" : "text-text-soft-400")}
            />
            <Text className={cn("text-label-xs", focused ? "text-primary-base" : "text-text-sub-600")}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
