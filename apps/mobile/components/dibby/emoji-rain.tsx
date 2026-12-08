// A short shower of sad faces over the whole screen, for calling a plan off: a bit of drama so the
// moment lands, then gone. Never in the way (no touches), and not at all with Reduce Motion.
// Decoration only, never an icon. Change `key` to play it again.

import { useEffect, useMemo } from "react";
import { Dimensions, StyleSheet, Text, View } from "react-native";
import { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { MotionView } from "@/lib/motion";

const FACES = ["😭", "🥲", "🫠", "😢", "💔", "😮‍💨"];
const COUNT = 22;

export function EmojiRain({ onDone }: { onDone?: () => void }) {
  const reduce = useReducedMotion();
  const { width, height } = Dimensions.get("window");
  const drops = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        face: FACES[i % FACES.length],
        x: Math.random() * (width - 32),
        delay: Math.random() * 500,
        duration: 1300 + Math.random() * 900,
        size: 24 + Math.random() * 14,
        spin: (Math.random() - 0.5) * 120,
        drift: (Math.random() - 0.5) * 60,
      })),
    [width]
  );

  useEffect(() => {
    const t = setTimeout(() => onDone?.(), reduce ? 0 : 2800);
    return () => clearTimeout(t);
  }, [onDone, reduce]);

  if (reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {drops.map((d, i) => (
        <Drop key={i} {...d} height={height} />
      ))}
    </View>
  );
}

function Drop({ face, x, delay, duration, size, spin, drift, height }: { face: string; x: number; delay: number; duration: number; size: number; spin: number; drift: number; height: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration, easing: Easing.in(Easing.quad) }));
  }, [t, delay, duration]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.85 ? 1 : (1 - t.value) / 0.15,
    transform: [{ translateY: -60 + t.value * (height + 120) }, { translateX: t.value * drift }, { rotate: `${t.value * spin}deg` }],
  }));
  return (
    <MotionView style={[{ position: "absolute", left: x, top: 0 }, style]}>
      <Text style={{ fontSize: size }}>{face}</Text>
    </MotionView>
  );
}
