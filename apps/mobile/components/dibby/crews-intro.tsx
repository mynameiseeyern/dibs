// The Crews tab before you're in any crew: a short show to watch, not a form to fill in. Five scenes
// play on their own like stories (bars along the top, tap a side to skip): the crew turns up, every
// plan's in one spot, the places you've been, Dibby remembering what you like, and sending the link.
// One button the whole time, Start a crew.
//
// The crew is three Dibby-shaped mates in their own colours (Sam violet, Mia rose, Jess sky), the
// same ones in every scene. Lime Dibby only turns up as the helper. They're stills, made sharp at
// 640px from the 1024px masters by scripts/tint-crew.py (React Native can't hue-shift an image).
//
// Motion stays calm: Apple's HIG ("add motion purposefully … gratuitous animation can distract") and
// Emil Kowalski's rules for UI motion. Things arrive with a short fade and a 10px rise on a strong
// ease-out, 220–320ms. No springs, no overshoot, nothing that bobs or loops, small things from 96%
// size (never from nothing). The only thing that travels is the invite, on an ease-in-out.
//
// Each scene is laid out on a fixed 390×480 board and shrunk to fit a small phone, never enlarged
// (that's what made the images soft). Reduce Motion: the scenes still change, nothing moves.

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import type { MonogramColour } from "@dibs/shared/types";
import * as Button from "@/components/ui/button";
import { MotionView } from "@/lib/motion";
import { useColour } from "@/lib/theme";
import { cn } from "@/utils/cn";
import { Monogram } from "./monogram";

const CREW = {
  skyLook: require("../../assets/dibby/crew/sky-look.webp"),
  roseHi: require("../../assets/dibby/crew/rose-hi.webp"),
  violetWave: require("../../assets/dibby/crew/violet-wave.webp"),
  violetCheer: require("../../assets/dibby/crew/violet-cheer.webp"),
  roseThumbs: require("../../assets/dibby/crew/rose-thumbs.webp"),
  skyEat: require("../../assets/dibby/crew/sky-eat.webp"),
  violetPoint: require("../../assets/dibby/crew/violet-point.webp"),
  roseLook: require("../../assets/dibby/crew/rose-look.webp"),
  skyShrug: require("../../assets/dibby/crew/sky-shrug.webp"),
  dibbyThink: require("../../assets/dibby/crew/dibby-think.webp"),
  skyPhone: require("../../assets/dibby/crew/sky-phone.webp"),
};

/** How things arrive: a short fade and a small rise on a strong ease-out. No springs. */
function arrive(delay: number, { rise = 10, from = 1, ms = 320 }: { rise?: number; from?: number; ms?: number } = {}) {
  return () => {
    "worklet";
    const to = (v: number) => withDelay(delay, withTiming(v, { duration: ms, easing: Easing.bezier(0.23, 1, 0.32, 1) }));
    return {
      initialValues: { opacity: 0, transform: [{ translateY: rise }, { scale: from }] },
      animations: { opacity: to(1), transform: [{ translateY: to(0) }, { scale: to(1) }] },
    };
  };
}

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
  // The scene showing, and the one before it (whose colour the new one fades in over).
  const [{ scene, prev }, setShow] = useState({ scene: 0, prev: 0 });
  const setScene = (next: (s: number) => number) => setShow((v) => ({ scene: next(v.scene), prev: v.scene }));
  const [playing, setPlaying] = useState(true);
  const [board, setBoard] = useState(1);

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
    setBoard(Math.min(width / BOARD_W, height / BOARD_H, 1));
  };
  const s = SCENES[scene];
  const enter = !reduce;

  return (
    <View className="flex-1 bg-bg-white-0">
      <View style={{ paddingTop: insets.top + 8 }} className={cn("flex-1 overflow-hidden rounded-b-[36px]", SCENES[prev].bg)}>
        <Animated.View key={`bg-${scene}`} entering={enter ? FadeIn.duration(280) : undefined} className={cn("absolute inset-0", s.bg)} />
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
        <Animated.View key={scene} entering={enter ? arrive(80, { rise: 6, ms: 260 }) : undefined} className="gap-1.5">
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
function At({ x, y, delay = 0, enter, kind = "rise", children }: { x: number; y: number; delay?: number; enter: boolean; kind?: "rise" | "small" | "fade"; children: ReactNode }) {
  const anim = !enter
    ? undefined
    : kind === "small"
      ? arrive(delay, { rise: 4, from: 0.96, ms: 220 })
      : kind === "fade"
        ? FadeIn.delay(delay).duration(300)
        : arrive(delay);
  return (
    <View style={{ position: "absolute", left: x, top: y }}>
      <Animated.View entering={anim}>{children}</Animated.View>
    </View>
  );
}

function Mate({ source, size }: { source: number; size: number }) {
  return <Image source={source} style={{ width: size, height: size }} contentFit="contain" accessible={false} />;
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
// Each one: the mates settle in first, then one or two small things, a beat apart. Nothing else moves.

/** 1 · Three mates turn up, name tags on, and someone's already asking about Friday. */
function TheUsuals({ enter }: { enter: boolean }) {
  return (
    <>
      <At x={-6} y={232} enter={enter}>
        <Mate source={CREW.skyLook} size={170} />
      </At>
      <At x={216} y={224} delay={80} enter={enter}>
        <Mate source={CREW.roseHi} size={178} />
      </At>
      <At x={92} y={200} delay={160} enter={enter}>
        <Mate source={CREW.violetWave} size={210} />
      </At>
      <At x={50} y={226} delay={500} enter={enter} kind="small">
        <Tag>Jess</Tag>
      </At>
      <At x={280} y={214} delay={560} enter={enter} kind="small">
        <Tag>Mia</Tag>
      </At>
      <At x={170} y={196} delay={620} enter={enter} kind="small">
        <Tag>Sam</Tag>
      </At>
      <At x={150} y={60} delay={1300} enter={enter} kind="small">
        <Bubble mine>same again fri?</Bubble>
      </At>
      <At x={60} y={118} delay={2100} enter={enter} kind="small">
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

/** 2 · The crew's plans, all in one list. */
function OneSpot({ enter }: { enter: boolean }) {
  return (
    <>
      <At x={-4} y={300} enter={enter}>
        <Mate source={CREW.violetCheer} size={150} />
      </At>
      <At x={250} y={300} delay={80} enter={enter}>
        <Mate source={CREW.roseThumbs} size={150} />
      </At>
      <At x={120} y={286} delay={160} enter={enter}>
        <Mate source={CREW.skyEat} size={160} />
      </At>
      {PLANS.map((p, i) => (
        <At key={p.title} x={40} y={28 + i * 74} delay={450 + i * 120} enter={enter}>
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
    </>
  );
}

const PINS = [
  { label: "Dumpling spot", x: 15, y: 207 },
  { label: "The beach", x: 127, y: 112 },
  { label: "Karaoke", x: 282, y: 12 },
];

/** 3 · The places they've been, joined up by a trail. */
function Places({ enter }: { enter: boolean }) {
  const trail = useColour("information-base");
  const pin = useColour("primary-base");
  const white = useColour("static-white");
  return (
    <>
      <At x={206} y={270} enter={enter}>
        <Mate source={CREW.violetPoint} size={180} />
      </At>
      <At x={0} y={320} delay={80} enter={enter}>
        <Mate source={CREW.roseLook} size={140} />
      </At>
      <At x={112} y={330} delay={160} enter={enter}>
        <Mate source={CREW.skyShrug} size={124} />
      </At>
      <At x={0} y={0} delay={400} enter={enter} kind="fade">
        <Svg width={BOARD_W} height={BOARD_H} accessible={false}>
          <Path d="M40 320 C 90 230, 150 260, 170 190 S 260 120, 320 90" fill="none" stroke={trail} strokeWidth={4} strokeLinecap="round" strokeDasharray="6 10" />
        </Svg>
      </At>
      {PINS.map((p, i) => (
        <At key={p.label} x={p.x} y={p.y} delay={700 + i * 250} enter={enter} kind="small">
          <View className="items-center gap-1">
            <Tag>{p.label}</Tag>
            <Svg width={30} height={38} viewBox="0 0 24 30" accessible={false}>
              <Path d="M12 29s-10-9-10-17a10 10 0 0 1 20 0c0 8-10 17-10 17z" fill={pin} />
              <Path d="M12 8a4 4 0 1 1 0 8a4 4 0 1 1 0-8z" fill={white} />
            </Svg>
          </View>
        </At>
      ))}
    </>
  );
}

const FACTS: { who: string; colour: MonogramColour; text: string; x: number; y: number }[] = [
  { who: "Sam B", colour: "violet", text: "Sam's not into coriander", x: 24, y: 40 },
  { who: "Mia K", colour: "rose", text: "Mia loves anything spicy", x: 130, y: 100 },
  { who: "Jess L", colour: "sky", text: "Jess is always keen on dumplings", x: 30, y: 160 },
];

/** 4 · Dibby thinks, and what the crew's into comes up beside him. */
function Remembers({ enter }: { enter: boolean }) {
  return (
    <>
      <At x={85} y={240} enter={enter}>
        <Mate source={CREW.dibbyThink} size={220} />
      </At>
      {FACTS.map((f, i) => (
        <At key={f.text} x={f.x} y={f.y} delay={500 + i * 450} enter={enter} kind="small">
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
    const t = setTimeout(() => setJoined(true), 2000);
    return () => clearTimeout(t);
  }, [enter]);
  return (
    <>
      <At x={4} y={250} enter={enter}>
        <Mate source={CREW.skyPhone} size={190} />
      </At>
      {enter ? <Sending /> : null}
      {joined ? null : (
        <Animated.View entering={enter ? FadeIn.delay(160).duration(300) : undefined} exiting={FadeOut.duration(200)} style={{ position: "absolute", left: 226, top: 270 }}>
          <View style={{ width: 140, height: 160 }} className="items-center justify-center rounded-t-full rounded-b-[40px] border-[2.5px] border-dashed border-primary-light">
            <Text className="text-title-h3 text-primary-base">+</Text>
          </View>
        </Animated.View>
      )}
      {joined ? (
        <>
          <At x={206} y={250} enter={enter}>
            <Mate source={CREW.roseHi} size={180} />
          </At>
          <At x={240} y={210} delay={350} enter={enter} kind="small">
            <Tag lime>Mia&apos;s in</Tag>
          </At>
        </>
      ) : null}
    </>
  );
}

/** The invite: fades in by Jess's phone, glides over to the empty spot, fades out. */
function Sending() {
  const t = useSharedValue(0);
  useEffect(() => {
    const ease = Easing.bezier(0.77, 0, 0.175, 1);
    t.value = withDelay(500, withSequence(withTiming(1, { duration: 240, easing: Easing.bezier(0.23, 1, 0.32, 1) }), withTiming(2, { duration: 700, easing: ease }), withTiming(3, { duration: 200 })));
  }, [t]);
  const style = useAnimatedStyle(() => {
    const v = t.value;
    const opacity = v < 1 ? v : v < 2 ? 1 : Math.max(0, 3 - v);
    const x = v < 2 ? Math.max(0, v - 1) * 80 : 80;
    return { position: "absolute", left: 150, top: 160, opacity, transform: [{ translateX: x }] };
  });
  return (
    <MotionView style={style}>
      <Bubble mine>get in the crew</Bubble>
    </MotionView>
  );
}
