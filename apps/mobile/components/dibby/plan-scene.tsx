// A painted scene with Dibby in it, behind the lit card (the web's app/p/[slug]/PlanScene.tsx). The
// drawing comes from @dibs/shared/scene-art, the same one the web draws. Give it a parent 358 wide
// by 300 tall, at any size. Just a picture: the card's words say everything.

import { useEffect, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { SvgXml } from "react-native-svg";
import { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from "react-native-reanimated";
import { SCENE_H, SCENE_W, sceneArt, type ScenePose } from "@dibs/shared/scene-art";
import type { PlanScene as Scene } from "@dibs/shared/scenes";
import { scenePaints } from "@dibs/ui/scene-paints";
import { MotionView } from "@/lib/motion";

// Made by packages/ui/assets/dibby/scenes.py.
const DIBBY: Record<ScenePose, number> = {
  beach: require("../../assets/dibby/scenes/beach.webp"),
  club: require("../../assets/dibby/scenes/club.webp"),
  coffee: require("../../assets/dibby/scenes/coffee.webp"),
  drinks: require("../../assets/dibby/scenes/drinks.webp"),
  event: require("../../assets/dibby/scenes/event.webp"),
  food: require("../../assets/dibby/scenes/food.webp"),
  games: require("../../assets/dibby/scenes/games.webp"),
  run: require("../../assets/dibby/scenes/run.webp"),
  social: require("../../assets/dibby/scenes/social.webp"),
  sport: require("../../assets/dibby/scenes/sport.webp"),
  trip: require("../../assets/dibby/scenes/trip.webp"),
  walk: require("../../assets/dibby/scenes/walk.webp"),
  wave: require("../../assets/dibby/scenes/wave.webp"),
  sleep: require("../../assets/dibby/scenes/sleep.webp"),
};

export const sceneColours = (scene: Scene) => {
  const { bg, text } = sceneArt(scene, scenePaints);
  return { bg, text };
};

/** `pop`: Dibby springs up once, when the screen opens. Still with Reduce Motion. */
export function PlanScene({ scene: { id, sky, going, over }, pop = false }: { scene: Scene; pop?: boolean }) {
  const art = useMemo(() => sceneArt({ id, sky, going, over }, scenePaints), [id, sky, going, over]);
  const still = useReducedMotion() || !pop;
  const up = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) up.value = withDelay(100, withSpring(1, { damping: 11, stiffness: 170 }));
  }, [still, up]);
  const rise = useAnimatedStyle(() => ({ opacity: Math.min(1, up.value * 3), transform: [{ translateY: (1 - up.value) * 50 }] }));
  const layer = (xml: string) => <SvgXml xml={`<svg viewBox="0 0 ${SCENE_W} ${SCENE_H}">${xml}</svg>`} width="100%" height="100%" style={StyleSheet.absoluteFill} />;
  const d = art.dibby;
  return (
    <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { overflow: "hidden", backgroundColor: art.bg }]}>
      {layer(art.back)}
      <MotionView style={[{ position: "absolute", left: `${(d.x / SCENE_W) * 100}%`, top: `${(d.y / SCENE_H) * 100}%`, width: `${(d.w / SCENE_W) * 100}%`, height: `${(d.h / SCENE_H) * 100}%` }, rise]}>
        <Image source={DIBBY[d.pose]} style={{ width: "100%", height: "100%" }} contentFit="contain" />
      </MotionView>
      {art.front ? layer(art.front) : null}
    </View>
  );
}
