// The Crews tab before you're in any crew: a short show to watch, not a form to fill in. Five scenes
// play on their own like stories (bars along the top, tap a side to skip): the crew turns up, every
// plan's in one spot, the places you've been, Dibby remembering what you like, and sending the link.
// One button the whole time, Start a crew.
//
// The crew is three Dibby-shaped mates in their own colours (Sam violet, Mia rose, Jess sky), the
// same ones in every scene. Lime Dibby only turns up as the helper. Their colours are baked in by
// scripts/tint-crew.py, since React Native can't hue-shift an image: stills in assets/dibby/crew, and
// the animated ones on the website (apps/web/public/dibby/crew), loaded and cached when Crews opens.
//
// Each scene is laid out on a fixed 390×480 board and scaled to fit whatever room the stage has, so
// it looks the same on a small phone. Reduce Motion: the scenes still change, nothing flies in.

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  FadeOut,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import type { MonogramColour } from "@dibs/shared/types";
import * as Button from "@/components/ui/button";
import { MotionView } from "@/lib/motion";
import { API_URL } from "@/lib/api";
import { useColour } from "@/lib/theme";
import { cn } from "@/utils/cn";
import { Monogram } from "./monogram";

/**
 * A mate's pose. Stills ship in the app. The animated ones are on the website (dibby.social/dibby/crew),
 * cached on the phone after the first look, with a still of their first frame shown until they load,
 * so they don't add 2 MB to the download and the scene still works offline.
 */
type Pose = { still: number; clip?: string };
const clip = (name: string) => `${API_URL}/dibby/crew/${name}.webp`;
const CREW: Record<string, Pose> = {
  skyLook: { still: require("../../assets/dibby/crew/sky-look-still.webp"), clip: clip("sky-look") },
  roseTalk: { still: require("../../assets/dibby/crew/rose-talk-hi-still.webp"), clip: clip("rose-talk-hi") },
  violetHi: { still: require("../../assets/dibby/crew/violet-hi-still.webp"), clip: clip("violet-hi") },
  violetCheer: { still: require("../../assets/dibby/crew/violet-cheer.webp") },
  roseThumbs: { still: require("../../assets/dibby/crew/rose-thumbs.webp") },
  skyHop: { still: require("../../assets/dibby/crew/sky-hop-still.webp"), clip: clip("sky-hop") },
  violetPoint: { still: require("../../assets/dibby/crew/violet-point-still.webp"), clip: clip("violet-point") },
  roseLook: { still: require("../../assets/dibby/crew/rose-look.webp") },
  skyShrug: { still: require("../../assets/dibby/crew/sky-shrug.webp") },
  skyPhone: { still: require("../../assets/dibby/crew/sky-phone-still.webp"), clip: clip("sky-phone") },
  // Dibby himself: already in the app for making a plan.
  dibbyThink: { still: require("../../assets/dibby/motion/talk-think.webp") },
};
const CLIPS = Object.values(CREW).flatMap((p) => (p.clip ? [p.clip] : []));

/** How long each scene plays before the next. */
const SCENE_MS = 4600;
/** The board every scene is laid out on, in points. */
const BOARD_W = 390;
const BOARD_H = 480;

const SCENES: { tag: string; bg: string; title: string; line: string }[] = [
  { tag: "The usuals", bg: "bg-primary-lighter", title: "Your crew. The usuals.", line: "The mates you always end up making plans with." },
  { tag: "Plans", bg: "bg-warning-lighter", title: "Every plan, one spot.", line: "Make plans for the crew. Crew-only ones stay in the crew." },
  { tag: "Places", bg: "bg-information-lighter", title: "Places you've been, saved.", line: "Every spot you've hit together, ready for next time." },
  { tag: "Dibby", bg: "bg-accent-lighter", title: "Dibby remembers what you're into.", line: "So the picks get better every time you go out." },
  { tag: "Invite", bg: "bg-primary-lighter", title: "Start one. Send the link.", line: "They ask to join, you let them in. That's it." },
];

export function CrewsIntro() {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [board, setBoard] = useState(1);

  // Fetch every clip now, so later scenes don't wait on the network.
  useEffect(() => {
    Image.prefetch(CLIPS, "disk").catch(() => {});
  }, []);

  // Only plays while the tab's on screen; coming back starts from where it was.
  useFocusEffect(
    useCallback(() => {
      setPlaying(true);
      return () => setPlaying(false);
    }, [])
  );
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setScene((s) => (s + 1) % SCENES.length), SCENE_MS);
    return () => clearTimeout(t);
  }, [scene, playing]);

  const go = (by: number) => {
    Haptics.selectionAsync();
    setScene((s) => (s + by + SCENES.length) % SCENES.length);
  };
  const onStage = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBoard(Math.min(width / BOARD_W, height / BOARD_H, 1.15));
  };
  const s = SCENES[scene];
  const enter = !reduce;

  return (
    <View className="flex-1 bg-bg-white-0">
      <View style={{ paddingTop: insets.top + 8 }} className={cn("flex-1 overflow-hidden rounded-b-[36px]", s.bg)}>
        <View className="flex-row items-center justify-between px-4">
          <Text accessibilityRole="header" className="text-title-h5 text-text-strong-950">
            Crews
          </Text>
          <Text className="text-label-sm text-text-sub-600">{s.tag}</Text>
        </View>
        <Bars scene={scene} playing={playing} />

        <View className="flex-1" onLayout={onStage}>
          <View pointerEvents="none" className="absolute inset-0 items-center justify-end">
            <View style={{ width: BOARD_W, height: BOARD_H, transform: [{ scale: board }], transformOrigin: "bottom" }}>
              {scene === 0 ? <TheUsuals key="0" enter={enter} /> : null}
              {scene === 1 ? <OneSpot key="1" enter={enter} /> : null}
              {scene === 2 ? <Places key="2" enter={enter} /> : null}
              {scene === 3 ? <Remembers key="3" enter={enter} /> : null}
              {scene === 4 ? <SendTheLink key="4" enter={enter} /> : null}
            </View>
          </View>
          {/* Tap the sides to skip, like stories. */}
          <View className="absolute inset-0 flex-row">
            <Pressable accessibilityRole="button" accessibilityLabel="Previous" onPress={() => go(-1)} className="w-[30%]" />
            <Pressable accessibilityRole="button" accessibilityLabel="Next" onPress={() => go(1)} className="flex-1" />
          </View>
        </View>
      </View>

      <View className="min-h-[132px] px-6 pt-5">
        <Animated.View key={scene} entering={enter ? FadeInDown.duration(380) : undefined} className="gap-1.5">
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" className="text-title-h3 text-text-strong-950">
            {s.title}
          </Text>
          <Text className="text-paragraph-md text-text-sub-600">{s.line}</Text>
        </Animated.View>
      </View>

      <View className="p-4 pt-2">
        <Button.Root size="large" block onPress={() => router.push("/crews/new")}>
          <Button.Icon name="add-line" />
          Start a crew
        </Button.Root>
      </View>
    </View>
  );
}

/** The story bars: done ones full, this one filling for as long as the scene plays. */
function Bars({ scene, playing }: { scene: number; playing: boolean }) {
  return (
    <View className="flex-row gap-1.5 px-4 pt-3">
      {SCENES.map((_, i) => (
        <View key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-faded-lighter">
          {i < scene ? <View className="h-1 w-full rounded-full bg-bg-strong-950" /> : null}
          {i === scene ? <Filling key={`${scene}-${playing}`} playing={playing} /> : null}
        </View>
      ))}
    </View>
  );
}

function Filling({ playing }: { playing: boolean }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (playing) p.value = withTiming(1, { duration: SCENE_MS, easing: Easing.linear });
  }, [playing, p]);
  const style = useAnimatedStyle(() => ({ height: 4, width: `${p.value * 100}%`, borderRadius: 999 }));
  return (
    <MotionView style={style}>
      <View className="h-1 w-full rounded-full bg-bg-strong-950" />
    </MotionView>
  );
}

// ——— pieces the scenes are made of ———

/** Something placed on the board, at x/y in board points, arriving after `delay` ms. */
function At({ x, y, delay = 0, enter, kind = "rise", children }: { x: number; y: number; delay?: number; enter: boolean; kind?: "rise" | "pop" | "drop" | "fade"; children: ReactNode }) {
  const anim = !enter
    ? undefined
    : kind === "pop"
      ? ZoomIn.delay(delay).springify().damping(12)
      : kind === "drop"
        ? FadeInUp.delay(delay).springify().damping(14)
        : kind === "fade"
          ? FadeIn.delay(delay).duration(400)
          : FadeInDown.delay(delay).springify().damping(14);
  return (
    <View style={{ position: "absolute", left: x, top: y }}>
      <Animated.View entering={anim}>{children}</Animated.View>
    </View>
  );
}

function Mate({ source, size, w, h }: { source: Pose; size?: number; w?: number; h?: number }) {
  const style = { width: w ?? size, height: h ?? size };
  if (!source.clip) return <Image source={source.still} style={style} contentFit="contain" accessible={false} />;
  return (
    <Image
      source={{ uri: source.clip }}
      placeholder={source.still}
      placeholderContentFit="contain"
      cachePolicy="disk"
      transition={0}
      style={style}
      contentFit="contain"
      accessible={false}
    />
  );
}

function Tag({ children, lime }: { children: string; lime?: boolean }) {
  return (
    <View className={cn("rounded-full px-3 py-1", lime ? "border-2 border-stroke-strong-950 bg-accent-base" : "bg-bg-white-0")}>
      <Text className={cn("text-label-sm", lime ? "text-static-black" : "text-text-strong-950")}>{children}</Text>
    </View>
  );
}

function Bubble({ children, mine, tail = "left" }: { children: string; mine?: boolean; tail?: "left" | "right" }) {
  return (
    <View className={cn("rounded-lg px-3.5 py-2", tail === "left" ? "rounded-bl-[6px]" : "rounded-br-[6px]", mine ? "bg-primary-base" : "bg-bg-white-0")}>
      <Text className={cn("text-label-md", mine ? "text-static-white" : "text-text-strong-950")}>{children}</Text>
    </View>
  );
}

// ——— the five scenes ———

/** 1 · Three mates turn up, name tags on, and someone's already asking about Friday. */
function TheUsuals({ enter }: { enter: boolean }) {
  return (
    <>
      <At x={-6} y={232} delay={50} enter={enter}>
        <Mate source={CREW.skyLook} size={170} />
      </At>
      <At x={216} y={224} delay={250} enter={enter}>
        <Mate source={CREW.roseTalk} size={178} />
      </At>
      <At x={92} y={200} delay={450} enter={enter}>
        <Mate source={CREW.violetHi} size={210} />
      </At>
      <At x={50} y={226} delay={700} enter={enter} kind="pop">
        <Tag>Jess</Tag>
      </At>
      <At x={280} y={214} delay={950} enter={enter} kind="pop">
        <Tag>Mia</Tag>
      </At>
      <At x={170} y={196} delay={1200} enter={enter} kind="pop">
        <Tag>Sam</Tag>
      </At>
      <At x={150} y={60} delay={1800} enter={enter} kind="pop">
        <Bubble mine>same again fri?</Bubble>
      </At>
      <At x={60} y={118} delay={2500} enter={enter} kind="pop">
        <Bubble tail="right">always</Bubble>
      </At>
    </>
  );
}

const PLANS = [
  { day: "FRI", date: "12", title: "Dumplings", meta: "4 in · crew only", tile: "bg-primary-lighter", ink: "text-primary-dark" },
  { day: "SUN", date: "14", title: "Beach day", meta: "Voting on where", tile: "bg-information-lighter", ink: "text-information-dark" },
  { day: "THU", date: "18", title: "Karaoke", meta: "Sam's hosting", tile: "bg-feature-lighter", ink: "text-feature-dark" },
];

/** 2 · The crew's plans drop into one list while they cheer. */
function OneSpot({ enter }: { enter: boolean }) {
  return (
    <>
      {PLANS.map((p, i) => (
        <At key={p.title} x={40} y={28 + i * 74} delay={150 + i * 300} enter={enter} kind="drop">
          <View style={{ width: 310 }} className="flex-row items-center gap-3 rounded-lg bg-bg-white-0 p-2.5">
            <View className={cn("size-11 items-center justify-center rounded-md", p.tile)}>
              <Text className={cn("text-[10px] font-sans-semibold leading-[12px]", p.ink)}>{p.day}</Text>
              <Text className={cn("text-label-lg", p.ink)}>{p.date}</Text>
            </View>
            <View className="flex-1">
              <Text className="text-label-md text-text-strong-950">{p.title}</Text>
              <Text className="text-paragraph-sm text-text-soft-400">{p.meta}</Text>
            </View>
          </View>
        </At>
      ))}
      <At x={-4} y={300} delay={1300} enter={enter}>
        <Mate source={CREW.violetCheer} size={150} />
      </At>
      <At x={250} y={300} delay={1450} enter={enter}>
        <Mate source={CREW.roseThumbs} size={150} />
      </At>
      <At x={146} y={250} delay={1600} enter={enter}>
        <Mate source={CREW.skyHop} w={100} h={180} />
      </At>
    </>
  );
}

const PINS = [
  { label: "Dumpling spot", x: 15, y: 207 },
  { label: "The beach", x: 127, y: 112 },
  { label: "Karaoke", x: 282, y: 12 },
];

/** 3 · A trail draws itself between the places they've been, pins popping up as it goes. */
function Places({ enter }: { enter: boolean }) {
  const trail = useColour("information-base");
  const pin = useColour("primary-base");
  const white = useColour("static-white");
  return (
    <>
      <At x={0} y={0} enter={enter} kind="fade">
        <Svg width={BOARD_W} height={BOARD_H} accessible={false}>
          <Path d="M40 320 C 90 230, 150 260, 170 190 S 260 120, 320 90" fill="none" stroke={trail} strokeWidth={4} strokeLinecap="round" strokeDasharray="6 10" />
        </Svg>
      </At>
      {PINS.map((p, i) => (
        <At key={p.label} x={p.x} y={p.y} delay={600 + i * 600} enter={enter} kind="pop">
          <View className="items-center gap-1">
            <Tag>{p.label}</Tag>
            <Svg width={30} height={38} viewBox="0 0 24 30" accessible={false}>
              <Path d="M12 29s-10-9-10-17a10 10 0 0 1 20 0c0 8-10 17-10 17z" fill={pin} />
              <Path d="M12 8a4 4 0 1 1 0 8a4 4 0 1 1 0-8z" fill={white} />
            </Svg>
          </View>
        </At>
      ))}
      <At x={206} y={270} delay={200} enter={enter}>
        <Mate source={CREW.violetPoint} size={180} />
      </At>
      <At x={0} y={320} delay={350} enter={enter}>
        <Mate source={CREW.roseLook} size={140} />
      </At>
      <At x={112} y={330} delay={500} enter={enter}>
        <Mate source={CREW.skyShrug} size={124} />
      </At>
    </>
  );
}

const FACTS: { who: string; colour: MonogramColour; text: string; x: number; y: number }[] = [
  { who: "Sam B", colour: "violet", text: "Sam's not into coriander", x: 24, y: 40 },
  { who: "Mia K", colour: "rose", text: "Mia loves anything spicy", x: 130, y: 100 },
  { who: "Jess L", colour: "sky", text: "Jess is always keen on dumplings", x: 30, y: 160 },
];

/** 4 · Dibby thinks out loud, and what the crew's into pops up around him. */
function Remembers({ enter }: { enter: boolean }) {
  return (
    <>
      <At x={85} y={240} enter={enter}>
        <Mate source={CREW.dibbyThink} size={220} />
      </At>
      {FACTS.map((f, i) => (
        <At key={f.text} x={f.x} y={f.y} delay={600 + i * 700} enter={enter} kind="pop">
          <View className="flex-row items-center gap-2 rounded-full bg-bg-white-0 py-1.5 pl-1.5 pr-3.5">
            <Monogram name={f.who} colour={f.colour} />
            <Text className="text-label-sm text-text-strong-950">{f.text}</Text>
          </View>
        </At>
      ))}
    </>
  );
}

/** 5 · Jess sends the link, the empty spot fills, and Mia's in. */
function SendTheLink({ enter }: { enter: boolean }) {
  const [joined, setJoined] = useState(!enter);
  useEffect(() => {
    if (!enter) return;
    const t = setTimeout(() => setJoined(true), 2200);
    return () => clearTimeout(t);
  }, [enter]);
  return (
    <>
      <At x={4} y={250} enter={enter}>
        <Mate source={CREW.skyPhone} size={190} />
      </At>
      {enter ? <Flying /> : null}
      {joined ? null : (
        <Animated.View exiting={FadeOut.duration(250)} style={{ position: "absolute", left: 226, top: 270 }}>
          <View style={{ width: 140, height: 160 }} className="items-center justify-center rounded-t-full rounded-b-[40px] border-[2.5px] border-dashed border-primary-light">
            <Text className="text-title-h3 text-primary-base">+</Text>
          </View>
        </Animated.View>
      )}
      {joined ? (
        <>
          <At x={206} y={250} enter={enter} kind="pop">
            <Mate source={CREW.roseTalk} size={180} />
          </At>
          <At x={240} y={210} delay={450} enter={enter} kind="pop">
            <Tag lime>Mia&apos;s in</Tag>
          </At>
        </>
      ) : null}
    </>
  );
}

/** The invite, flying from Jess's phone over to the empty spot. */
function Flying() {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(500, withSequence(withTiming(1, { duration: 450 }), withTiming(2, { duration: 800 }), withTiming(3, { duration: 350 })));
  }, [t]);
  const style = useAnimatedStyle(() => {
    const v = t.value;
    const opacity = v < 1 ? v : v < 2 ? 1 : Math.max(0, 3 - v);
    const x = v < 1 ? -60 + v * 60 : v < 2 ? (v - 1) * 70 : 70 + (v - 2) * 40;
    const y = v < 1 ? 20 - v * 20 : v < 2 ? -(v - 1) * 6 : -6 + (v - 2) * 16;
    const scale = v < 1 ? 0.6 + v * 0.4 : v < 2 ? 1 : 1 - (v - 2) * 0.5;
    return { position: "absolute", left: 150, top: 160, opacity, transform: [{ translateX: x }, { translateY: y }, { scale }] };
  });
  return (
    <MotionView style={style}>
      <Bubble mine>get in the crew</Bubble>
    </MotionView>
  );
}

