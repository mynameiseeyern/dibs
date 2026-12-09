// What's new (P-ARV-4): the sheet that opens once when a new update is posted, WhatsApp style. Each
// feature is a card: a UI piece zoomed in on flat violet or lime, a NEW sticker, a line or two.
// Several features page sideways. The main button says "Update on the App Store" only when the
// features need a newer build than this one; otherwise "Try it" (when the card links somewhere),
// "Next", or "Got it".

import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  Modal,
  Platform,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import Animated, {
  FadeInDown,
  ZoomIn,
  useReducedMotion,
} from "react-native-reanimated";
import { router } from "expo-router";
import { Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  needsStoreUpdate,
  whatsNewCards,
  type InboxUpdate,
  type WhatsNewFeature,
} from "@dibs/shared/inbox";
import * as Button from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { glyphs } from "@/components/ui/icon-glyphs";
import { installedVersion, openStore } from "@/lib/whats-new";
import { cn } from "@/utils/cn";

export function WhatsNew({
  update,
  onClose,
}: {
  update: InboxUpdate;
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const cards = whatsNewCards(update);
  const [page, setPage] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const store = needsStoreUpdate(installedVersion(), update.min_app_version);
  const card = cards[page]!;
  const last = page === cards.length - 1;
  const link = card.link && card.link !== "/" ? card.link : null;

  const go = (to: number) => {
    scroller.current?.scrollTo({ x: to * width, animated: true });
    setPage(to);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const to = Math.round(e.nativeEvent.contentOffset.x / width);
    if (to !== page && to >= 0 && to < cards.length) setPage(to);
  };
  const open = (to: string) => {
    onClose();
    if (to.startsWith("/")) router.push(to as never);
    else Linking.openURL(to).catch(() => {});
  };

  const main = store ? (
    <Button.Root size="large" block onPress={openStore}>
      <Button.Icon
        name={Platform.OS === "android" ? "google-play-line" : "app-store-line"}
      />
      {Platform.OS === "android"
        ? "Update on Google Play"
        : "Update on the App Store"}
    </Button.Root>
  ) : link ? (
    <Button.Root size="large" block onPress={() => open(link)}>
      Try it
    </Button.Root>
  ) : !last ? (
    <Button.Root size="large" block onPress={() => go(page + 1)}>
      Next
    </Button.Root>
  ) : (
    <Button.Root size="large" block onPress={onClose}>
      Got it
    </Button.Root>
  );

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SafeAreaView
        edges={Platform.OS === "ios" ? ["bottom"] : ["top", "bottom"]}
        className="flex-1 bg-bg-white-0"
      >
        <View className="flex-row items-center justify-between px-4 pb-1 pt-4">
          <Text className="text-label-sm uppercase text-text-sub-600">
            What&apos;s new
          </Text>
          <Button.Root
            variant="neutral"
            mode="ghost"
            size="medium"
            iconOnly
            accessibilityLabel="Close"
            onPress={onClose}
          >
            <Button.Icon name="close-line" />
          </Button.Root>
        </View>

        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={onScroll}
          className="flex-1"
        >
          {cards.map((c, i) => (
            <View key={i} style={{ width }} className="flex-1 px-4">
              <Card
                feature={c}
                tone={i % 2 ? "lime" : "violet"}
                active={i === page}
              />
            </View>
          ))}
        </ScrollView>

        <View className="gap-3 px-4 pb-4 pt-3">
          {cards.length > 1 ? (
            <View
              className="flex-row justify-center gap-1.5"
              accessibilityLabel={`${page + 1} of ${cards.length}`}
            >
              {cards.map((_, i) => (
                <View
                  key={i}
                  className={cn(
                    "h-2 rounded-full",
                    i === page ? "w-5 bg-primary-base" : "w-2 bg-bg-soft-200",
                  )}
                />
              ))}
            </View>
          ) : null}
          {main}
          {store && !last ? (
            <Button.Root
              variant="neutral"
              mode="ghost"
              block
              onPress={() => go(page + 1)}
            >
              Next
            </Button.Root>
          ) : (
            <Button.Root
              variant="neutral"
              mode="ghost"
              block
              onPress={() => {
                onClose();
                router.push("/inbox");
              }}
            >
              See all updates
            </Button.Root>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function Card({
  feature,
  tone,
  active,
}: {
  feature: WhatsNewFeature;
  tone: "violet" | "lime";
  active: boolean;
}) {
  const reduce = useReducedMotion();
  const icon = (
    feature.icon && feature.icon in glyphs ? feature.icon : "sparkling-2-line"
  ) as IconName;
  return (
    <View className="flex-1 gap-5 pt-2">
      <View
        className={cn(
          "relative flex-1 items-center justify-center overflow-hidden rounded-[28px]",
          tone === "violet" ? "bg-primary-base" : "bg-accent-base",
        )}
        style={{ minHeight: 260 }}
      >
        {/* Re-keyed when the card comes into view, so the piece pops in each time. */}
        {active ? (
          <Animated.View
            key="art"
            entering={
              reduce ? undefined : ZoomIn.springify().damping(14).delay(120)
            }
            className="items-center justify-center"
          >
            {feature.art === "days" ? (
              <DaysArt />
            ) : feature.art === "calendar" ? (
              <CalendarArt />
            ) : feature.art === "feedback" ? (
              <FeedbackArt />
            ) : (
              <View className="size-28 items-center justify-center rounded-[32px] bg-bg-white-0">
                <Icon
                  name={icon}
                  className={cn(
                    "text-[56px] leading-[56px]",
                    tone === "violet"
                      ? "text-primary-base"
                      : "text-text-strong-950",
                  )}
                />
              </View>
            )}
          </Animated.View>
        ) : null}
        <View
          className={cn(
            "absolute left-5 top-5 rounded-full px-3 py-1",
            tone === "violet" ? "bg-accent-base" : "bg-bg-strong-950",
          )}
          style={{ transform: [{ rotate: "-8deg" }] }}
        >
          <Text
            className={cn(
              "text-label-sm",
              tone === "violet" ? "text-static-black" : "text-text-white-0",
            )}
          >
            NEW
          </Text>
        </View>
      </View>
      {active ? (
        <Animated.View
          key="words"
          entering={reduce ? undefined : FadeInDown.duration(260).delay(200)}
          className="gap-2 pb-2"
        >
          <Text
            accessibilityRole="header"
            className="text-title-h3 text-text-strong-950"
          >
            {feature.title}
          </Text>
          <Text className="text-paragraph-lg text-text-sub-600">
            {feature.body}
          </Text>
        </Animated.View>
      ) : (
        <View className="gap-2 pb-2">
          <Text className="text-title-h3 text-text-strong-950">
            {feature.title}
          </Text>
          <Text className="text-paragraph-lg text-text-sub-600">
            {feature.body}
          </Text>
        </View>
      )}
    </View>
  );
}

// ---------- The pictures: real UI pieces, drawn at a bigger size than in the app ----------

function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <View
      className={cn(
        "w-[264px] gap-2 rounded-[22px] bg-bg-white-0 p-4",
        className,
      )}
    >
      {children}
    </View>
  );
}

/** "Which day works?": three days, ticks, and the leader. */
function DaysArt() {
  const days = [
    { day: "Sat 13", n: 5, best: true },
    { day: "Sun 14", n: 3, best: false },
    { day: "Fri 19", n: 1, best: false },
  ];
  return (
    <Panel>
      <Text className="text-label-md text-text-strong-950">
        Which day works?
      </Text>
      {days.map((d) => (
        <View
          key={d.day}
          className={cn(
            "flex-row items-center gap-3 rounded-xl px-3 py-2.5",
            d.best ? "bg-primary-lighter" : "bg-bg-weak-50",
          )}
        >
          <View
            className={cn(
              "size-6 items-center justify-center rounded-full",
              d.best
                ? "bg-primary-base"
                : "border border-stroke-soft-200 bg-bg-white-0",
            )}
          >
            {d.best ? (
              <Icon
                name="check-line"
                className="text-[16px] leading-[16px] text-static-white"
              />
            ) : null}
          </View>
          <Text className="flex-1 text-label-md text-text-strong-950">
            {d.day}
          </Text>
          {d.best ? (
            <View className="rounded-full bg-primary-base px-2 py-0.5">
              <Text className="text-label-xs text-static-white">
                Best so far
              </Text>
            </View>
          ) : null}
          <Text className="text-label-sm text-text-sub-600">{d.n}</Text>
        </View>
      ))}
    </Panel>
  );
}

/** Free or busy under each day, from the phone's own calendar. */
function CalendarArt() {
  const rows = [
    { day: "Sat 13", line: "Looks free", free: true },
    { day: "Sun 14", line: "Busy 12 – 3pm", free: false },
    { day: "Fri 19", line: "Looks free", free: true },
  ];
  return (
    <Panel>
      {rows.map((r) => (
        <View key={r.day} className="flex-row items-center gap-3 py-1.5">
          <View className="size-10 items-center justify-center rounded-xl bg-bg-weak-50">
            <Icon
              name="calendar-line"
              className="text-[20px] leading-[20px] text-text-sub-600"
            />
          </View>
          <View className="flex-1">
            <Text className="text-label-md text-text-strong-950">{r.day}</Text>
            <View className="flex-row items-center gap-1.5">
              <View
                className={cn(
                  "size-2 rounded-full",
                  r.free ? "bg-success-base" : "bg-text-soft-400",
                )}
              />
              <Text
                className={cn(
                  "text-paragraph-sm",
                  r.free ? "text-success-dark" : "text-text-sub-600",
                )}
              >
                {r.line}
              </Text>
            </View>
          </View>
        </View>
      ))}
    </Panel>
  );
}

/** A bit of a feedback thread: your message, then it gets fixed. */
function FeedbackArt() {
  return (
    <View className="w-[272px] gap-2">
      <View
        className="self-end rounded-[20px] rounded-br-md bg-bg-white-0 px-4 py-2.5"
        style={{ maxWidth: 230 }}
      >
        <Text className="text-paragraph-md text-text-strong-950">
          The Send button hides behind the keyboard
        </Text>
      </View>
      <View className="self-center flex-row items-center gap-1.5 rounded-full bg-bg-white-0 px-3 py-1">
        <Icon
          name="checkbox-circle-fill"
          className="text-[16px] leading-[16px] text-success-base"
        />
        <Text className="text-label-xs text-text-strong-950">Fixed</Text>
      </View>
      <View
        className="self-start rounded-[20px] rounded-bl-md bg-bg-white-0 px-4 py-2.5"
        style={{ maxWidth: 230 }}
      >
        <Text className="text-label-xs text-text-sub-600">Dibby</Text>
        <Text className="text-paragraph-md text-text-strong-950">
          Sorted in the latest update. Thanks!
        </Text>
      </View>
    </View>
  );
}
