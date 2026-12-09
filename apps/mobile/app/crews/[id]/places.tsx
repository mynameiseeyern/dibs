import { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { sortPlaces, type CrewHistory, type CrewPlace, type PlaceSort } from "@dibs/shared/crew-history";
import { Icon } from "@/components/ui/icon";
import * as SegmentedControl from "@/components/ui/segmented-control";
import { TopBar } from "@/components/dibby/top-bar";
import { NeedsAccount } from "@/components/dibby/crews-strip";
import { PlacePhoto } from "@/components/dibby/place";
import { getCrewHistory } from "@/lib/crew-history";
import { usePlace } from "@/lib/places";
import { useSession } from "@/lib/session";

const dateLabel = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

/**
 * Places we've been (ARV-102): every spot from the crew's past plans, with Google's photo, the
 * last date and the recap stars. Tap one to make a new crew plan there. Rows load their photo as
 * they scroll into view (each Places load is billed).
 */
export default function CrewPlaces() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useSession();
  const [history, setHistory] = useState<CrewHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<PlaceSort>("recent");
  const signedIn = state.status === "signedIn";

  useFocusEffect(
    useCallback(() => {
      if (!signedIn) return;
      getCrewHistory(id)
        .then(setHistory)
        .catch((e) => setError((e as Error).message));
    }, [id, signedIn])
  );
  const places = useMemo(() => (history ? sortPlaces(history.places, sort) : []), [history, sort]);

  if (!signedIn) return <NeedsAccount />;
  return (
    <SafeAreaView className="flex-1" edges={["bottom"]}>
      <TopBar title="Places we've been" />
      {!history ? (
        error ? <Text className="p-4 text-paragraph-md text-text-sub-600">{error}</Text> : null
      ) : (
        <FlatList
          data={places}
          keyExtractor={(p) => p.place_id ?? `name:${p.name}`}
          contentContainerClassName="gap-3 p-4"
          ListHeaderComponent={
            places.length > 1 ? (
              <SegmentedControl.Root value={sort} onValueChange={(v) => setSort(v as PlaceSort)}>
                <SegmentedControl.List>
                  <SegmentedControl.Trigger value="recent">Most recent</SegmentedControl.Trigger>
                  <SegmentedControl.Trigger value="rated">Best rated</SegmentedControl.Trigger>
                </SegmentedControl.List>
              </SegmentedControl.Root>
            ) : undefined
          }
          ListEmptyComponent={<Text className="text-paragraph-md text-text-sub-600">Nowhere yet. Once a crew plan&rsquo;s happened, its spot shows up here.</Text>}
          renderItem={({ item }) => <PlaceRow place={item} crewId={id} />}
        />
      )}
    </SafeAreaView>
  );
}

function PlaceRow({ place, crewId }: { place: CrewPlace; crewId: string }) {
  const info = usePlace(place.place_id);
  const visits = place.visits === 1 ? "Once" : `${place.visits} times`;
  const stars = place.rating ? `★ ${place.rating.toFixed(1)}` : "Not rated";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${place.name}. ${visits}, last on ${dateLabel(place.last_at)}. ${stars}. Make a new plan here.`}
      onPress={() =>
        router.push({ pathname: "/new", params: { crew: crewId, place_name: place.name, ...(place.place_id ? { place_id: place.place_id } : {}) } })
      }
      className="flex-row items-center gap-3 rounded-lg border border-stroke-soft-200 bg-bg-white-0 p-2 active:bg-bg-weak-50"
    >
      <View className="size-16 overflow-hidden rounded-md">
        <PlacePhoto place={info} className="h-16 w-16" />
      </View>
      <View className="flex-1 gap-0.5">
        <Text numberOfLines={1} className="text-label-md text-text-strong-950">
          {place.name}
        </Text>
        <Text className="text-paragraph-xs text-text-sub-600">
          {visits} · last {dateLabel(place.last_at)}
        </Text>
        <Text className="text-paragraph-xs text-text-sub-600">{stars}</Text>
      </View>
      <View className="items-center gap-0.5 px-1">
        <Icon name="add-line" className="text-[20px] leading-[22px] text-primary-base" />
        <Text className="text-paragraph-xs text-primary-dark">Plan</Text>
      </View>
    </Pressable>
  );
}
