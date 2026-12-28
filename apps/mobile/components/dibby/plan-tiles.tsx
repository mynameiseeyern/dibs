// The four buttons under a plan's cards, always the same ones in the same order: your answer, Share,
// Calendar and Ask Dibby (the web's app/p/[slug]/PlanTiles.tsx), and the latest from Activity.

import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import type { MonogramColour } from "@dibs/shared/types";
import { Icon, type IconName } from "@/components/ui/icon";
import { Monogram } from "@/components/dibby/monogram";
import { cn } from "@/utils/cn";

const DIBBY = require("../../assets/dibby/icon-192.webp");

export interface Tile {
  key: string;
  /** "dibby" is Dibby's face. */
  icon: IconName | "dibby";
  label: string;
  /** VoiceOver, when the label's short for it. */
  says?: string;
  /** Your answer, once you're going. */
  on?: boolean;
  expanded?: boolean;
  onPress: () => void;
}

export function PlanTiles({ tiles }: { tiles: Tile[] }) {
  if (!tiles.length) return null;
  return (
    <View className="flex-row gap-2">
      {tiles.map((t) => (
        <Pressable key={t.key} accessibilityRole="button" accessibilityLabel={t.says ?? t.label} accessibilityState={t.expanded === undefined ? undefined : { expanded: t.expanded }} onPress={t.onPress} className="flex-1 items-center gap-2 active:opacity-70">
          <View className={cn("size-[60px] items-center justify-center overflow-hidden rounded-[20px]", t.on ? "bg-crew-mint" : "bg-bg-soft-200")}>
            {t.icon === "dibby" ? <Image source={DIBBY} style={{ width: 60, height: 60 }} /> : <Icon name={t.icon} className={cn("text-[26px] leading-[26px]", t.on ? "text-static-black" : "text-text-strong-950")} />}
          </View>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] leading-[18px] text-text-strong-950">
            {t.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The newest thing on the plan, with whoever did it. Opens Activity. */
export function LatestRow({ line, author, colour, dibby, unread, onPress }: { line: string; author: string | null; colour: MonogramColour | null; dibby: boolean; unread: number; onPress: () => void }): ReactNode {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Activity: ${line}${unread ? `, ${unread} new` : ""}`} onPress={onPress} className="min-h-16 flex-row items-center gap-3 rounded-[20px] border border-stroke-soft-200 bg-bg-white-0 px-4 py-3 active:opacity-80">
      {dibby ? (
        <Image source={DIBBY} style={{ width: 32, height: 32, borderRadius: 10 }} />
      ) : author && colour ? (
        <Monogram name={author} colour={colour} size={32} />
      ) : (
        <View className="w-8 items-center">
          <Icon name="pulse-line" className="text-[24px] leading-[24px] text-text-strong-950" />
        </View>
      )}
      <Text numberOfLines={2} className="flex-1 font-sans-semibold text-[16px] leading-[21px] text-text-strong-950">
        {line}
      </Text>
      {unread ? (
        <View className="rounded-full bg-primary-base px-2.5 py-[3px]">
          <Text className="font-sans-semibold text-[13px] leading-[18px] text-static-white">{unread} new</Text>
        </View>
      ) : (
        <Icon name="arrow-right-s-line" className="text-[20px] leading-[20px] text-text-soft-400" />
      )}
    </Pressable>
  );
}
