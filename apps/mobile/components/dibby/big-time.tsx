import { useRef, useState } from "react";
import { Pressable, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import * as Haptics from "expo-haptics";
import { cn } from "@/utils/cn";

/** "19:30" → { h: 7, m: 30, pm: true }. */
function split(hhmm: string) {
  const [H, M] = hhmm.split(":").map(Number);
  return { h: H % 12 === 0 ? 12 : H % 12, m: M, pm: H >= 12 };
}
const join = (h: number, m: number, pm: boolean) => `${String((h % 12) + (pm ? 12 : 0)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;

/** How far round the dial the marks sit, as a share of its radius (the web's 38% of the box). */
const RING = 0.76;
/** The dial at its biggest, in points. */
const DIAL = 248;

/**
 * A big, Android-style time, like the web's BigTime (apps/web/app/new/BigTime.tsx): big hour and
 * minute boxes, an am/pm switch, and a clock dial. Tap a number or drag round the dial; picking
 * the hour flips it to minutes, like Android. Minutes go in fives. Plain React Native, no native
 * module, so it's safe to ship in an OTA update.
 *
 * The value is "HH:mm", 24-hour Sydney wall clock, like the rest of the app.
 */
export function BigTime({ value, onChange }: { value: string; onChange: (hhmm: string) => void }) {
  const { h, m, pm } = split(value);
  const [mode, setMode] = useState<"h" | "m">("h");
  const [size, setSize] = useState(0);
  // The last value the drag landed on, so each step buzzes once.
  const last = useRef(value);

  const set = (next: string) => {
    if (next === last.current) return;
    last.current = next;
    Haptics.selectionAsync();
    onChange(next);
  };

  /** Where a touch on the dial points: which hour, or which five minutes. */
  const at = (e: GestureResponderEvent) => {
    const r = size / 2;
    const x = e.nativeEvent.locationX - r;
    const y = e.nativeEvent.locationY - r;
    const deg = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
    if (mode === "h") {
      const n = Math.round(deg / 30) % 12;
      return join(n === 0 ? 12 : n, m, pm);
    }
    return join(h, (Math.round(deg / 30) % 12) * 5, pm);
  };

  const marks = Array.from({ length: 12 }, (_, i) => {
    const v = mode === "h" ? (i === 0 ? 12 : i) : i * 5;
    const a = (i * 30 * Math.PI) / 180;
    return {
      v,
      label: mode === "h" ? String(v) : String(v).padStart(2, "0"),
      x: 0.5 + (RING / 2) * Math.sin(a),
      y: 0.5 - (RING / 2) * Math.cos(a),
      on: mode === "h" ? v === h : v === m,
    };
  });
  const handDeg = mode === "h" ? (h % 12) * 30 : m * 6;
  const MARK = 48;

  // The boxes read out and step with VoiceOver's swipe up and down, since the dial is a drag.
  const step = (unit: "h" | "m", by: number) => {
    if (unit === "h") set(join((((h - 1 + by) % 12) + 12) % 12 + 1, m, pm));
    else set(join(h, (((m + by * 5) % 60) + 60) % 60, pm));
  };

  return (
    <View className="items-center gap-5">
      <View className="flex-row items-center gap-1">
        <TimeBox label="Hour" text={String(h)} on={mode === "h"} onPress={() => setMode("h")} onStep={(by) => step("h", by)} />
        <Text className="w-5 pb-2 text-center text-title-display text-text-strong-950" accessible={false}>
          :
        </Text>
        <TimeBox label="Minutes" text={String(m).padStart(2, "0")} on={mode === "m"} onPress={() => setMode("m")} onStep={(by) => step("m", by)} />
        <View className="ml-3 h-[84px] w-[60px] overflow-hidden rounded-md border-2 border-stroke-sub-300" accessibilityRole="radiogroup" accessibilityLabel="Morning or afternoon">
          {(["am", "pm"] as const).map((k, i) => {
            const on = (k === "pm") === pm;
            return (
              <Pressable
                key={k}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => set(join(h, m, k === "pm"))}
                className={cn("flex-1 items-center justify-center", i === 1 && "border-t-2 border-stroke-sub-300", on ? "bg-primary-lighter" : "active:bg-bg-soft-200")}
              >
                <Text className={cn("text-label-lg", on ? "text-primary-dark" : "text-text-sub-600")}>{k}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* The dial is a circle the width of the screen, up to DIAL: sized in points, since a
          percentage or aspect-ratio box stretches to the screen's height inside a flex column. */}
      <View className="w-full items-center" onLayout={(e: LayoutChangeEvent) => setSize(Math.min(e.nativeEvent.layout.width, DIAL))}>
      <View
        className="rounded-full bg-bg-soft-200"
        style={{ width: size, height: size }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        // Keep the drag when it wanders: the sheet or screen mustn't scroll from under it.
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          last.current = value;
          set(at(e));
        }}
        onResponderMove={(e) => set(at(e))}
        onResponderRelease={() => {
          // Like Android: pick the hour, then it flips to minutes.
          if (mode === "h") setMode("m");
        }}
      >
        {size ? (
          <View pointerEvents="none" style={{ position: "absolute", inset: 0 }}>
            <View
              className="absolute bg-primary-base"
              style={{
                left: size / 2 - 1,
                top: size / 2,
                width: 2,
                height: (size / 2) * RING,
                transformOrigin: "top",
                transform: [{ rotate: `${180 + handDeg}deg` }],
              }}
            />
            <View className="absolute h-2.5 w-2.5 rounded-full bg-primary-base" style={{ left: size / 2 - 5, top: size / 2 - 5 }} />
            {marks.map((k) => (
              <View
                key={k.label}
                className={cn("absolute items-center justify-center rounded-full", k.on && "bg-primary-base")}
                style={{ width: MARK, height: MARK, left: k.x * size - MARK / 2, top: k.y * size - MARK / 2 }}
              >
                <Text className={cn("text-label-lg", k.on ? "text-static-white" : "text-text-strong-950")} style={{ fontVariant: ["tabular-nums"] }}>
                  {k.label}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      </View>
    </View>
  );
}

function TimeBox({ label, text, on, onPress, onStep }: { label: string; text: string; on: boolean; onPress: () => void; onStep: (by: number) => void }) {
  return (
    <Pressable
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === "increment" ? 1 : -1)}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      className={cn("h-[84px] w-[100px] items-center justify-center rounded-md", on ? "border-2 border-primary-base bg-primary-lighter" : "bg-bg-soft-200")}
    >
      <Text className={cn("text-title-display", on ? "text-primary-dark" : "text-text-strong-950")} style={{ fontVariant: ["tabular-nums"] }}>
        {text}
      </Text>
    </Pressable>
  );
}
