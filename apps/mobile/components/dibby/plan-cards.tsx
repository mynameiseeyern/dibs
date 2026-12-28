// The plan page's info cards (the web's app/p/[slug]/PlanCards.tsx, same look): When, Where and
// Who, plus the bill afterwards. One is lit, on its painted scene (plan-scene.tsx; the bill is
// plain violet), the rest are plain. What they say, and
// which one's lit, comes from @dibs/shared/plan-cards. Under them, quiet one-line rows: your
// answer, the calendar, the latest from Activity.

import type { ReactNode } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { spots, type PlanCardKind, type PlanInfoCard } from "@dibs/shared/plan-cards";
import { SCENE_H, SCENE_W } from "@dibs/shared/scene-art";
import type { PlanScene as Scene } from "@dibs/shared/scenes";
import type { MonogramColour } from "@dibs/shared/types";
import * as Avatar from "@/components/ui/avatar";
import * as AvatarGroup from "@/components/ui/avatar-group";
import { Icon, type IconName } from "@/components/ui/icon";
import { cn } from "@/utils/cn";
import { PickedByDibby } from "./picked-by-dibby";
import { PlanScene, sceneColours } from "./plan-scene";

type Face = { name: string; colour: MonogramColour };

export function PlanCards({ lit, rest, scene, faces, onPress, byDibby }: { /** Who's in, for the row of faces on Who. Empty when they can't see. */ faces: Face[]; lit: PlanInfoCard; rest: PlanInfoCard[]; /** What's painted behind the lit card. */ scene: Scene; onPress: Partial<Record<PlanCardKind, () => void>>; /** The set place is one Dibby put forward. */ byDibby?: boolean }) {
  return (
    <View className="gap-2.5">
      {lit.kind === "bill" ? <InfoCard card={lit} lit onPress={onPress.bill} /> : <SceneCard card={lit} scene={scene} onPress={onPress[lit.kind]} />}
      <View className="flex-row gap-2.5">
        {rest.map((c) => (
          <InfoCard key={c.kind} card={c} onPress={onPress[c.kind]} byDibby={byDibby && c.kind === "where"} faces={c.kind === "who" ? faces : undefined} />
        ))}
      </View>
    </View>
  );
}

/**
 * The lit card, on its scene. The words shrink with the picture on a small phone, and only grow a
 * little with the phone's text size, so they stay clear of the drawing. VoiceOver gets it all.
 */
function SceneCard({ card: c, scene, onPress }: { card: PlanInfoCard; scene: Scene; onPress?: () => void }) {
  const { width } = useWindowDimensions();
  const u = Math.min(1, (width - 32) / SCENE_W);
  const { text } = sceneColours(scene);
  const type = (size: number, line: number) => ({ color: text, fontSize: size * u, lineHeight: line * u });
  // "3 of 5" is wide, so it and a place's name next to it go down a size.
  const wide = (c.num?.length ?? 0) > 3;
  const long = c.big.length > (wide ? 8 : 14);
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={[`${c.label}: ${c.big}`, ...c.lines, c.metric ? `${c.metric} ${c.num}` : null].filter(Boolean).join(", ")}
      className="overflow-hidden rounded-[24px] active:opacity-80"
      style={{ aspectRatio: SCENE_W / SCENE_H }}
    >
      <PlanScene scene={scene} pop />
      <View className="flex-row items-start justify-between gap-3" style={{ paddingHorizontal: 20 * u, paddingTop: 18 * u }}>
        <View className="shrink">
          <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold" style={type(14, 20)}>
            {c.label}
          </Text>
          <Text maxFontSizeMultiplier={1} numberOfLines={long ? 2 : 1} adjustsFontSizeToFit={!long} className="font-display tracking-[-0.5px]" style={long ? type(30, 34) : type(44, 50)}>
            {c.big}
          </Text>
          {c.short.map((l) => (
            <Text key={l} maxFontSizeMultiplier={1.1} numberOfLines={1} className="font-sans-medium" style={type(16, 22)}>
              {l}
            </Text>
          ))}
        </View>
        {c.metric ? (
          <View className="shrink-0 items-end">
            <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold" style={type(14, 20)}>
              {c.metric}
            </Text>
            <Text maxFontSizeMultiplier={1} className="font-display tracking-[-0.5px]" style={wide ? type(30, 34) : type(44, 50)}>
              {c.num}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function InfoCard({ card: c, lit = false, onPress, byDibby, faces = [] }: { faces?: Face[]; card: PlanInfoCard; lit?: boolean; onPress?: () => void; byDibby?: boolean }) {
  const long = c.big.length > 14;
  const sub = lit ? "text-static-white" : "text-text-sub-600";
  const main = lit ? "text-static-white" : "text-text-strong-950";
  const big = lit ? (long ? "text-[32px] leading-[38px]" : "text-[44px] leading-[52px]") : long ? "text-[20px] leading-[26px]" : "text-[24px] leading-[30px]";
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={[`${c.label}: ${c.big}`, ...c.lines, byDibby ? "Picked by Dibby" : null, c.metric ? (c.arrow ? c.metric : `${c.metric} ${c.num}`) : null].filter(Boolean).join(", ")}
      className={cn("justify-between gap-4 rounded-[24px] active:opacity-80", lit ? "min-h-[204px] bg-primary-base p-5" : "min-h-[164px] flex-1 border border-stroke-soft-200 bg-bg-white-0 p-4")}
    >
      <View>
        <Text className={cn("font-sans-semibold text-[14px] leading-[20px]", sub)}>{c.label}</Text>
        <Text numberOfLines={lit ? 2 : 3} className={cn("font-display tracking-[-0.5px]", big, main)}>
          {c.big}
        </Text>
        {faces.length && spots(c) ? <Text className={cn("font-sans-medium text-[14px] leading-[20px]", sub)}>{spots(c)}</Text> : null}
      </View>
      {faces.length ? (
        <AvatarGroup.Root size="32">
          {faces.slice(0, faces.length > 4 ? 3 : 4).map((f, i) => (
            <Avatar.Root key={i} color={f.colour} name={f.name} />
          ))}
          {faces.length > 4 ? <AvatarGroup.Overflow>{`+${faces.length - 3}`}</AvatarGroup.Overflow> : null}
        </AvatarGroup.Root>
      ) : (
      <View className="flex-row items-end justify-between gap-2">
        <View className="shrink">
          {c.lines.map((l) => (
            <Text key={l} numberOfLines={2} className={cn("font-sans-medium", lit ? "text-[16px] leading-[23px]" : "text-[14px] leading-[20px]", sub)}>
              {l}
            </Text>
          ))}
          {byDibby ? <PickedByDibby textClassName="text-[14px] leading-[20px]" /> : null}
        </View>
        {c.metric ? (
          <View className="shrink-0 items-end">
            <Text className={cn("font-sans-semibold text-[13px] leading-[18px]", sub)}>{c.metric}</Text>
            {c.arrow ? (
              <Icon name="arrow-right-up-line" className={cn("text-[36px] leading-[36px]", main)} />
            ) : (
              <Text className={cn("font-display tracking-[-0.5px]", lit ? "text-[52px] leading-[54px]" : "text-[36px] leading-[38px]", main)}>{c.num}</Text>
            )}
          </View>
        ) : null}
      </View>
      )}
    </Pressable>
  );
}

/** The rows under the cards, with a hairline between them. */
export function PlanRows({ children }: { children: ReactNode[] }) {
  const rows = children.filter(Boolean);
  if (!rows.length) return null;
  return (
    <View className="px-1">
      {rows.map((r, i) => (
        <View key={i} className={i ? "border-t border-stroke-soft-200" : undefined}>
          {r}
        </View>
      ))}
    </View>
  );
}

/** One line: an icon (or the lime tick, once you're in), what it says, and what tapping does. */
export function PlanRow({ icon, tick, text, end, label, onPress }: { icon?: IconName; tick?: boolean; text: string; end?: string; label?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? [text, end].filter(Boolean).join(", ")} onPress={onPress} className="min-h-[52px] flex-row items-center gap-3 active:opacity-70">
      {tick ? (
        <View className="size-6 items-center justify-center rounded-full bg-accent-base">
          <Icon name="check-line" className="text-[16px] leading-[16px] text-static-black" />
        </View>
      ) : icon ? (
        <View className="w-6 items-center">
          <Icon name={icon} className="text-[22px] leading-[22px] text-text-strong-950" />
        </View>
      ) : null}
      <Text numberOfLines={1} className="flex-1 font-sans-semibold text-[16px] leading-[22px] text-text-strong-950">
        {text}
      </Text>
      {end ? <Text className="font-sans-semibold text-[14px] leading-[20px] text-primary-dark">{end}</Text> : null}
    </Pressable>
  );
}
