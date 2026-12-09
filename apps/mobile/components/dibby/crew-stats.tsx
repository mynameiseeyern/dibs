import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { agoLabel, type CrewHistory } from "@dibs/shared/crew-history";
import { Icon } from "@/components/ui/icon";
import { getCrewHistory } from "@/lib/crew-history";

/**
 * The crew page's stats strip (ARV-103) and the way into Places we've been (ARV-102). Light and
 * about the crew, never about who's slack. Nothing shows until the crew's had a hangout.
 */
export function CrewStats({ crewId }: { crewId: string }) {
  const [loaded, setLoaded] = useState<{ history: CrewHistory; at: number } | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      getCrewHistory(crewId)
        .then((h) => live && setLoaded({ history: h, at: Date.now() }))
        .catch(() => {});
      return () => {
        live = false;
      };
    }, [crewId])
  );
  if (!loaded || !loaded.history.stats.last_at) return null;
  const { stats, places } = loaded.history;
  const tiles = [
    { label: "This year", value: `${stats.this_year} ${stats.this_year === 1 ? "hangout" : "hangouts"}` },
    { label: "Last hung out", value: agoLabel(stats.last_at!, loaded.at) },
    ...(stats.top_spot ? [{ label: "Top spot", value: stats.top_spot.name }] : []),
  ];

  return (
    <View className="gap-3">
      <View className="flex-row gap-2">
        {tiles.map((t) => (
          <View key={t.label} className="flex-1 gap-0.5 rounded-lg bg-bg-weak-50 p-3">
            <Text className="text-paragraph-xs text-text-sub-600">{t.label}</Text>
            <Text numberOfLines={2} className="text-label-md text-text-strong-950">
              {t.value}
            </Text>
          </View>
        ))}
      </View>
      {places.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/crews/${crewId}/places`)}
          className="min-h-12 flex-row items-center gap-3 rounded-lg border border-stroke-soft-200 bg-bg-white-0 px-3 active:bg-bg-weak-50"
        >
          <Icon name="map-pin-line" className="text-[20px] leading-[22px] text-text-sub-600" />
          <Text className="flex-1 text-label-md text-text-strong-950">Places we&rsquo;ve been</Text>
          <Text className="text-paragraph-sm text-text-sub-600">{places.length}</Text>
          <Icon name="arrow-right-s-line" className="text-[20px] leading-[22px] text-text-soft-400" />
        </Pressable>
      ) : null}
    </View>
  );
}
