// A place, full screen: the page that opens when you tap a place on a plan. Laid out like a
// curated travel guide rather than a map listing: the photos edge to edge, the name big, one quiet
// line under it, then the details as labelled rows. The actions float in a bar at the bottom so
// they stay put while you read (the thing you came to do first, then Directions, Website, Share).
//
// Everything here is Google's (through the server, `?full=1`, loaded only once the page opens,
// since each load is billed) and nothing but the place ID is ever kept (Places terms). A place
// typed in (someone's place, a spot in a park) shows its name and address instead.
//
// Motion: the photos stretch when you pull down and drift up slower than the page when you scroll,
// a compact bar with the name fades in once the big name has gone, and the action bar rises in.
// With Reduce Motion the page simply scrolls.

import { useState } from "react";
import { ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, Share, Text, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import Reanimated, { Extrapolation, FadeInDown, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PlaceInfo } from "@dibs/shared/api";
import { Icon, type IconName } from "@/components/ui/icon";
import { MotionView } from "@/lib/motion";
import { usePlace } from "@/lib/places";
import { useColour, useShadow } from "@/lib/theme";
import { cn } from "@/utils/cn";

export type PlaceAction = { label: string; onPress: () => void; icon?: IconName };

/** "Newtown" out of "123 King St, Newtown NSW 2042, Australia", or null when it isn't that shape. */
export function suburbOf(address: string | null | undefined): string | null {
  if (!address) return null;
  const part = address.split(",").map((s) => s.trim()).find((s) => /\b(NSW|VIC|QLD|SA|WA|TAS|ACT|NT)\b/.test(s));
  const suburb = part?.replace(/\s*\b(NSW|VIC|QLD|SA|WA|TAS|ACT|NT)\b.*$/, "").trim();
  return suburb || null;
}

/** The one quiet line under the name: "Newtown · $$ · ★ 4.5 (1,203)". */
function descriptor(place: PlaceInfo | null, address: string | null): string | null {
  const parts = [
    suburbOf(place?.address ?? address),
    place?.price ? "$".repeat(place.price) : null,
    place?.rating ? `★ ${place.rating.toFixed(1)}${place.ratings ? ` (${place.ratings.toLocaleString("en-AU")})` : ""}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/**
 * The place page. Same props as the bottom sheet it replaces, so every place on a plan opens it.
 * `action` is the thing you came to do ("Vote for this"): it leads the action bar.
 */
export function PlaceSheet({
  open,
  onOpenChange,
  placeId,
  name,
  address,
  action,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  placeId: string | null;
  name: string;
  address: string | null;
  action?: PlaceAction | null;
}) {
  return (
    <Modal
      visible={open}
      animationType="slide"
      // iOS: the card sheet that pulls down to close. Android: the whole screen, back closes it.
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={() => onOpenChange(false)}
    >
      {open ? <PlacePage placeId={placeId} name={name} address={address} action={action ?? null} onClose={() => onOpenChange(false)} /> : null}
    </Modal>
  );
}

function PlacePage({ placeId, name, address, action, onClose }: { placeId: string | null; name: string; address: string | null; action: PlaceAction | null; onClose: () => void }) {
  const place = usePlace(placeId, true);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const top = Platform.OS === "ios" ? 12 : insets.top + 8;
  const hero = placeId ? Math.round(Math.min(width * 1.05, height * 0.52)) : 160;
  const title = place?.name ?? name;
  const where = place?.address ?? address;
  const photos = place?.photos?.length ? place.photos : place?.photo ? [place.photo] : [];
  const maps = place?.maps_url ?? (where || name ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where ?? name)}` : null);

  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  // Pull down: the photo stretches from the top. Scroll up: it drifts at half speed.
  const heroStyle = useAnimatedStyle(() => {
    if (reduce) return {};
    const v = y.value;
    return v < 0
      ? { transform: [{ translateY: v / 2 }, { scale: 1 + -v / hero }] }
      : { transform: [{ translateY: v * 0.5 }] };
  });
  // The compact bar fades in as the big name scrolls under it.
  const barStyle = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [hero - 40, hero + 30], [0, 1], Extrapolation.CLAMP) }));
  const barTitle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [hero + 10, hero + 50], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: reduce ? 0 : interpolate(y.value, [hero + 10, hero + 50], [6, 0], Extrapolation.CLAMP) }],
  }));

  const tiles: Tile[] = [];
  if (action) tiles.push({ icon: action.icon ?? "check-line", label: action.label, onPress: () => (Haptics.selectionAsync(), action.onPress()), lead: true });
  if (maps) tiles.push({ icon: "direction-line", label: "Directions", onPress: () => Linking.openURL(maps) });
  if (place?.website) tiles.push({ icon: "global-line", label: "Website", onPress: () => Linking.openURL(place.website!) });
  else if (place?.phone) tiles.push({ icon: "phone-line", label: "Call", onPress: () => Linking.openURL(`tel:${place.phone!.replace(/\s/g, "")}`) });
  if (maps) tiles.push({ icon: "share-forward-line", label: "Share", onPress: () => Share.share(Platform.OS === "ios" ? { message: title, url: maps } : { message: `${title}\n${maps}` }).catch(() => {}) });

  const closeShadow = useShadow("sm");
  const barSpace = 64 + 16 + Math.max(insets.bottom, 12);
  const line = descriptor(place, address);

  return (
    <View className="flex-1 bg-bg-white-0">
      <Reanimated.ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: barSpace + 24 }}>
        <View style={{ height: hero }}>
          <MotionView style={[{ height: hero, transformOrigin: "50% 0%" }, heroStyle]}>
            <Hero photos={photos} loading={!!placeId && !place} height={hero} width={width} />
          </MotionView>
        </View>

        <View className="gap-7 bg-bg-white-0 px-4 pt-5">
          <View className="gap-2">
            {place?.kind ? <Text className="text-subheading-xs uppercase text-text-soft-400">{place.kind}</Text> : null}
            <Text accessibilityRole="header" className="text-title-h3 text-text-strong-950">
              {title}
            </Text>
            {line ? <Text className="text-paragraph-md text-text-sub-600">{line}</Text> : null}
            {place?.open_now != null ? (
              <View className="flex-row items-center gap-1.5 pt-0.5">
                <View className={cn("size-2 rounded-full", place.open_now ? "bg-success-base" : "bg-error-base")} />
                <Text className={place.open_now ? "text-label-sm text-success-base" : "text-label-sm text-error-base"}>{place.open_now ? "Open now" : "Closed now"}</Text>
              </View>
            ) : null}
          </View>

          {place?.summary ? <Text className="text-paragraph-lg text-text-strong-950">{place.summary}</Text> : null}

          {placeId && !place ? <ActivityIndicator /> : null}

          <View>
            {place?.hours?.length ? (
              <Section label="Hours" first>
                <Hours lines={place.hours} />
              </Section>
            ) : null}
            {where ? (
              <Section label="Address" first={!place?.hours?.length}>
                <Value onPress={maps ? () => Linking.openURL(maps) : undefined}>{where}</Value>
              </Section>
            ) : null}
            {place?.phone ? (
              <Section label="Phone">
                <Value onPress={() => Linking.openURL(`tel:${place.phone!.replace(/\s/g, "")}`)}>{place.phone}</Value>
              </Section>
            ) : null}
            {place?.website ? (
              <Section label="Website">
                <Value onPress={() => Linking.openURL(place.website!)}>{place.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</Value>
              </Section>
            ) : null}
          </View>

          {place?.reviews?.length ? (
            <View className="gap-4">
              <Text className="text-subheading-xs uppercase text-text-soft-400">What people say</Text>
              {place.reviews.map((r, i) => (
                <View key={i} className="gap-1.5">
                  <Text numberOfLines={5} className="text-paragraph-md text-text-strong-950">
                    {r.text}
                  </Text>
                  <Text className="text-paragraph-xs text-text-sub-600">
                    {[r.author, r.rating ? `${"★".repeat(Math.round(r.rating))}${"☆".repeat(5 - Math.round(r.rating))}` : null, r.when].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {place ? <Text className="text-paragraph-xs text-text-soft-400">From Google Maps</Text> : null}
        </View>
      </Reanimated.ScrollView>

      {/* The compact bar: white, with the name, once you've scrolled past the big one. */}
      <MotionView pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, height: top + 48 }, barStyle]}>
        <View className="flex-1 border-b border-stroke-soft-200 bg-bg-white-0" />
      </MotionView>
      <MotionView pointerEvents="none" style={[{ position: "absolute", top: top + 10, left: 68, right: 68 }, barTitle]}>
        <Text numberOfLines={1} accessible={false} className="text-center text-label-lg text-text-strong-950">
          {title}
        </Text>
      </MotionView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={Platform.OS === "ios" ? "Close" : "Back"}
        onPress={onClose}
        hitSlop={8}
        style={[{ position: "absolute", top, left: 16 }, closeShadow]}
        className="size-10 items-center justify-center rounded-full bg-bg-white-0 active:opacity-80"
      >
        <Icon name={Platform.OS === "ios" ? "close-line" : "arrow-left-s-line"} className="text-[22px] leading-[22px] text-text-strong-950" />
      </Pressable>

      {tiles.length ? <ActionBar tiles={tiles} bottom={Math.max(insets.bottom, 12)} /> : null}
    </View>
  );
}

/** The photos, edge to edge and paged, with dots, and who took the one you're on. */
function Hero({ photos, loading, height, width }: { photos: { uri: string; by: string | null }[]; loading: boolean; height: number; width: number }) {
  const [at, setAt] = useState(0);
  const spinner = useColour("primary-base");
  if (!photos.length)
    return (
      <View style={{ height }} className="items-center justify-center bg-bg-weak-50">
        {loading ? <ActivityIndicator color={spinner} /> : <Icon name="map-pin-2-line" className="text-[36px] leading-[36px] text-primary-base" />}
      </View>
    );
  const by = photos[Math.min(at, photos.length - 1)]?.by;
  return (
    <View style={{ height }} className="bg-bg-weak-50">
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {photos.map((p, i) => (
          <Image key={p.uri} source={{ uri: p.uri }} style={{ width, height }} contentFit="cover" transition={250} accessibilityLabel={`Photo ${i + 1} of ${photos.length}`} />
        ))}
      </ScrollView>
      {photos.length > 1 ? (
        <View pointerEvents="none" className="absolute bottom-3 left-0 right-0 flex-row justify-center gap-1.5">
          {photos.map((p, i) => (
            <View key={p.uri} className={cn("h-1.5 rounded-full bg-static-white", i === at ? "w-4" : "w-1.5")} style={{ opacity: i === at ? 1 : 0.55 }} />
          ))}
        </View>
      ) : null}
      {by ? (
        <Text numberOfLines={1} className="absolute right-3 top-3 max-w-[60%] text-[11px] leading-[14px] text-static-white" style={{ textShadowColor: "rgba(0,0,0,0.5)", textShadowRadius: 4 }}>
          Photo: {by}
        </Text>
      ) : null}
    </View>
  );
}

/** A labelled row, the way a guidebook lists the details: small caps label, then the value. */
function Section({ label, first, children }: { label: string; first?: boolean; children: React.ReactNode }) {
  return (
    <View className={cn("gap-1.5 py-4", !first && "border-t border-stroke-soft-200")}>
      <Text className="text-subheading-xs uppercase text-text-soft-400">{label}</Text>
      {children}
    </View>
  );
}

function Value({ onPress, children }: { onPress?: () => void; children: React.ReactNode }) {
  if (!onPress) return <Text className="text-paragraph-md text-text-strong-950">{children}</Text>;
  return (
    <Pressable accessibilityRole="link" onPress={onPress} className="min-h-11 justify-center active:opacity-70">
      <Text className="text-paragraph-md text-primary-dark">{children}</Text>
    </Pressable>
  );
}

/** Today's hours, tap for the week. Google's lines start Monday; JS days start Sunday. */
function Hours({ lines }: { lines: string[] }) {
  const [open, setOpen] = useState(false);
  const today = lines[(new Date().getDay() + 6) % 7] ?? lines[0];
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityHint="Shows the whole week" onPress={() => setOpen(!open)} className="flex-row items-start gap-2 active:opacity-70">
      <View className="flex-1 gap-1">
        {(open ? lines : [today]).map((l) => {
          const [day, ...rest] = l.split(": ");
          return (
            <View key={l} className="flex-row gap-3">
              <Text className={cn("w-24 text-paragraph-md", l === today ? "text-text-strong-950" : "text-text-sub-600")}>{rest.length ? day : ""}</Text>
              <Text className={cn("flex-1 text-paragraph-md", l === today ? "text-text-strong-950" : "text-text-sub-600")}>{rest.length ? rest.join(": ") : l}</Text>
            </View>
          );
        })}
      </View>
      <Icon name={open ? "arrow-up-s-line" : "arrow-down-s-line"} className="text-[20px] leading-[22px] text-text-sub-600" />
    </Pressable>
  );
}

type Tile = { icon: IconName; label: string; onPress: () => void; lead?: boolean };

/** The floating bar: up to four tiles, icon over label. The lead tile (your vote) is violet. */
function ActionBar({ tiles, bottom }: { tiles: Tile[]; bottom: number }) {
  const shadow = useShadow("md");
  return (
    <Reanimated.View entering={FadeInDown.duration(280).delay(120)} pointerEvents="box-none" className="absolute left-4 right-4" style={{ bottom }}>
      <View className="flex-row gap-1.5 rounded-2xl bg-bg-strong-950 p-1.5" style={shadow}>
        {tiles.slice(0, 4).map((t) => (
          <Pressable
            key={t.label}
            accessibilityRole="button"
            accessibilityLabel={t.label}
            onPress={t.onPress}
            className={cn("min-h-14 flex-1 items-center justify-center gap-1 rounded-xl px-1 active:opacity-80", t.lead && "bg-primary-base")}
          >
            <Icon name={t.icon} className={cn("text-[20px] leading-[20px]", t.lead ? "text-static-white" : "text-text-white-0")} />
            <Text numberOfLines={1} className={cn("text-[12px] font-sans-semibold leading-[16px]", t.lead ? "text-static-white" : "text-text-white-0")}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </Reanimated.View>
  );
}
