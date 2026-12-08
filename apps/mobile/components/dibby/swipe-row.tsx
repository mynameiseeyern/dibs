// A row you can swipe sideways for one quick action each way, like a mail app: drag right for the
// `right` action (shown behind, on the left), drag left for the `left` action (shown on the right).
// Let go past the line and it fires; short of it and the row springs back. A tick of haptics as you
// cross the line, so you know before you let go.
//
// Built on React Native's PanResponder and Reanimated, both already in the app, so it ships as an
// over-the-air update (no new native module). Only takes over once the drag is clearly sideways,
// so the list still scrolls. Every action is also an accessibility action and in the long-press
// sheet, because a swipe is hard to find.

import { useMemo, useRef, type ReactNode } from "react";
import { PanResponder, Text, View, type AccessibilityActionEvent } from "react-native";
import * as Haptics from "expo-haptics";
import { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming, Extrapolation } from "react-native-reanimated";
import { Icon, type IconName } from "@/components/ui/icon";
import { MotionView } from "@/lib/motion";
import { useColour } from "@/lib/theme";

export type SwipeAction = { label: string; icon: IconName; tone: "ink" | "error"; onAction: () => void };

const LINE = 96;
const SPRING = { damping: 20, stiffness: 260, mass: 0.6 };

export function SwipeRow({
  children,
  right,
  left,
  onSwiping,
}: {
  children: ReactNode;
  /** Drag to the right. */
  right?: SwipeAction | null;
  /** Drag to the left. */
  left?: SwipeAction | null;
  /** Tell the list to stop scrolling while a row's being dragged. */
  onSwiping?: (swiping: boolean) => void;
}) {
  const x = useSharedValue(0);
  const past = useRef(false);
  const ink = useColour("bg-strong-950");
  const red = useColour("error-base");
  const tone = (t: SwipeAction["tone"]) => (t === "ink" ? ink : red);

  const actions = useRef({ right, left, onSwiping });
  actions.current = { right, left, onSwiping };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => {
          const { right, left } = actions.current;
          if (Math.abs(g.dx) < 12 || Math.abs(g.dx) < Math.abs(g.dy) * 1.6) return false;
          return g.dx > 0 ? Boolean(right) : Boolean(left);
        },
        onPanResponderGrant: () => {
          past.current = false;
          actions.current.onSwiping?.(true);
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          const { right, left } = actions.current;
          const dx = g.dx > 0 ? (right ? g.dx : 0) : left ? g.dx : 0;
          // A little resistance past the line.
          const eased = Math.abs(dx) > LINE ? Math.sign(dx) * (LINE + (Math.abs(dx) - LINE) * 0.35) : dx;
          x.value = eased;
          const over = Math.abs(dx) >= LINE;
          if (over !== past.current) {
            past.current = over;
            Haptics.selectionAsync().catch(() => {});
          }
        },
        onPanResponderRelease: (_, g) => {
          const { right, left, onSwiping } = actions.current;
          onSwiping?.(false);
          const action = g.dx >= LINE ? right : g.dx <= -LINE ? left : null;
          x.value = withSpring(0, SPRING);
          if (action) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            action.onAction();
          }
        },
        onPanResponderTerminate: () => {
          actions.current.onSwiping?.(false);
          x.value = withTiming(0, { duration: 180 });
        },
      }),
    [x]
  );

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const rightStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [8, 40], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(x.value, [0, LINE, LINE + 30], [0.8, 1, 1.06], Extrapolation.CLAMP) }],
  }));
  const leftStyle = useAnimatedStyle(() => ({
    opacity: interpolate(-x.value, [8, 40], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(-x.value, [0, LINE, LINE + 30], [0.8, 1, 1.06], Extrapolation.CLAMP) }],
  }));

  const a11y = [right, left].filter((a): a is SwipeAction => Boolean(a));
  const onA11y = (e: AccessibilityActionEvent) => a11y.find((a) => a.label === e.nativeEvent.actionName)?.onAction();

  return (
    <View accessibilityActions={a11y.map((a) => ({ name: a.label, label: a.label }))} onAccessibilityAction={onA11y}>
      {right ? (
        <MotionView pointerEvents="none" style={[{ position: "absolute", left: 4, top: 0, bottom: 0, justifyContent: "center" }, rightStyle]}>
          <Pill action={right} colour={tone(right.tone)} />
        </MotionView>
      ) : null}
      {left ? (
        <MotionView pointerEvents="none" style={[{ position: "absolute", right: 4, top: 0, bottom: 0, justifyContent: "center" }, leftStyle]}>
          <Pill action={left} colour={tone(left.tone)} />
        </MotionView>
      ) : null}
      <MotionView style={rowStyle} {...responder.panHandlers}>
        {children}
      </MotionView>
    </View>
  );
}

function Pill({ action, colour }: { action: SwipeAction; colour: string }) {
  return (
    <View style={{ backgroundColor: colour }} className="flex-row items-center gap-1.5 rounded-full px-3.5 py-2.5">
      <Icon name={action.icon} className="text-[16px] leading-[16px] text-static-white" />
      <Text className="text-label-sm text-static-white">{action.label}</Text>
    </View>
  );
}
