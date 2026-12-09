import { useCallback, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import type { CrewMemory, FoodCount, Learned, MemoryKind } from "@dibs/shared/crew-memory";
import { Icon, type IconName } from "@/components/ui/icon";
import * as LinkButton from "@/components/ui/link-button";
import { toast } from "@/components/ui/toast";
import { TopBar } from "@/components/dibby/top-bar";
import { NeedsAccount } from "@/components/dibby/crews-strip";
import { changeCrewMemory, getCrewMemory, setFoodPicks } from "@/lib/crew-memory";
import { useSession } from "@/lib/session";

const DIBBY_FACE = require("@dibs/ui/assets/logos/export/dibby-ai-member-256.png");

const KINDS: { kind: MemoryKind; title: string; icon: IconName }[] = [
  { kind: "area", title: "Usual areas", icon: "map-pin-line" },
  { kind: "place", title: "Places you've been", icon: "restaurant-line" },
  { kind: "time", title: "Times that tend to work", icon: "time-line" },
];

/**
 * What Dibby knows about a crew (ARV-100). What it learned from the crew's plans, which anyone in
 * the crew can remove (or bring back), and your own food likes and dislikes, which only you change.
 */
export default function CrewMemoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useSession();
  const [memory, setMemory] = useState<CrewMemory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);
  const signedIn = state.status === "signedIn";

  useFocusEffect(
    useCallback(() => {
      if (!signedIn) return;
      getCrewMemory(id)
        .then(setMemory)
        .catch((e) => setError((e as Error).message));
    }, [id, signedIn])
  );

  if (!signedIn) return <NeedsAccount />;
  if (!memory)
    return (
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <TopBar title="What Dibby knows" />
        {error ? <Text className="p-4 text-paragraph-md text-text-sub-600">{error}</Text> : null}
      </SafeAreaView>
    );

  async function run(fn: () => Promise<CrewMemory>, done?: string) {
    setBusy(true);
    try {
      setMemory(await fn());
      if (done) toast.success(done);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const m = memory;
  const remove = (l: Learned) => run(() => changeCrewMemory(id, { action: "remove", key: l.key }), `Dibby's forgotten ${l.label}`);
  const restore = (l: Learned) => run(() => changeCrewMemory(id, { action: "restore", key: l.key }), `${l.label}'s back`);
  const toggle = (list: "likes" | "dislikes", label: string) => {
    const now = m.mine[list];
    const next = now.includes(label) ? now.filter((x) => x !== label) : [...now, label];
    if (next.length > 8) return toast.error("Eight's the most. Take one off first.");
    // Show it straight away; the server's answer replaces it.
    setMemory({ ...m, mine: { ...m.mine, [list]: next } });
    run(() => setFoodPicks(id, { ...m.mine, [list]: next }));
  };

  return (
    <SafeAreaView className="flex-1" edges={["bottom"]}>
      <TopBar title="What Dibby knows" />
      <ScrollView contentContainerClassName="gap-8 p-4">
        <View className="flex-row items-start gap-3">
          <Image source={DIBBY_FACE} accessibilityIgnoresInvertColors style={{ width: 40, height: 40, borderRadius: 20 }} />
          <Text className="flex-1 text-paragraph-md text-text-sub-600">
            Dibby uses this when you ask it for ideas on this crew&rsquo;s plans, and says when it does. Anyone in the crew can remove something it&rsquo;s picked up.
          </Text>
        </View>

        <View className="gap-4">
          <Text accessibilityRole="header" className="text-label-lg text-text-strong-950">
            From your plans
          </Text>
          {m.learned.length === 0 ? (
            <Text className="text-paragraph-sm text-text-sub-600">Nothing yet. Dibby learns from crew plans once they&rsquo;ve happened.</Text>
          ) : (
            KINDS.map(({ kind, title, icon }) => {
              const items = m.learned.filter((l) => l.kind === kind);
              if (!items.length) return null;
              return (
                <View key={kind} className="gap-1">
                  <Text className="pb-1 text-subheading-sm uppercase text-text-soft-400">{title}</Text>
                  <View className="rounded-lg border border-stroke-soft-200 bg-bg-white-0 px-3">
                    {items.map((l, i) => (
                      <View key={l.key} className={`min-h-12 flex-row items-center gap-3 py-2 ${i > 0 ? "border-t border-stroke-soft-200" : ""}`}>
                        <Icon name={icon} className="text-[18px] leading-[20px] text-text-soft-400" />
                        <View className="flex-1">
                          <Text className="text-label-md text-text-strong-950">{l.label}</Text>
                          <Text className="text-paragraph-xs text-text-sub-600">{l.count === 1 ? "1 plan" : `${l.count} plans`}</Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${l.label}`}
                          disabled={busy}
                          onPress={() => remove(l)}
                          hitSlop={8}
                          className="size-11 items-center justify-center rounded-md active:bg-bg-weak-50"
                        >
                          <Icon name="close-line" className="text-[20px] leading-[22px] text-text-sub-600" />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                </View>
              );
            })
          )}
          {m.removed.length ? (
            <View className="gap-2">
              <LinkButton.Root variant="gray" className="self-start" onPress={() => setShowRemoved(!showRemoved)}>
                {showRemoved ? "Hide what's been removed" : `Removed (${m.removed.length})`}
              </LinkButton.Root>
              {showRemoved
                ? m.removed.map((l) => (
                    <View key={l.key} className="min-h-11 flex-row items-center gap-3">
                      <Text className="flex-1 text-paragraph-sm text-text-sub-600">{l.label}</Text>
                      <LinkButton.Root variant="primary" disabled={busy} onPress={() => restore(l)}>
                        Bring back
                      </LinkButton.Root>
                    </View>
                  ))
                : null}
            </View>
          ) : null}
        </View>

        <View className="gap-4">
          <View className="gap-1">
            <Text accessibilityRole="header" className="text-label-lg text-text-strong-950">
              Your food
            </Text>
            <Text className="text-paragraph-sm text-text-sub-600">
              Only you can change these. Dibby sees the crew&rsquo;s as a count, never who. No allergies here: tell your crew those yourself.
            </Text>
          </View>
          <Picks title="You like" options={m.options.likes} picked={m.mine.likes} onToggle={(f) => toggle("likes", f)} />
          <Picks title="You'd rather skip" options={m.options.dislikes} picked={m.mine.dislikes} onToggle={(f) => toggle("dislikes", f)} />
        </View>

        {m.crew.likes.length || m.crew.dislikes.length ? (
          <View className="gap-3">
            <Text accessibilityRole="header" className="text-label-lg text-text-strong-950">
              The crew
            </Text>
            <Counts title="Likes" items={m.crew.likes} />
            <Counts title="Rather skip" items={m.crew.dislikes} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Picks({ title, options, picked, onToggle }: { title: string; options: string[]; picked: string[]; onToggle: (f: string) => void }) {
  return (
    <View className="gap-2">
      <Text className="text-label-sm text-text-sub-600">{title}</Text>
      <View className="flex-row flex-wrap gap-2">
        {options.map((f) => {
          const on = picked.includes(f);
          return (
            <Pressable
              key={f}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => onToggle(f)}
              className={`min-h-11 flex-row items-center gap-1 rounded-full border px-4 active:opacity-80 ${on ? "border-primary-base bg-primary-lighter" : "border-stroke-soft-200 bg-bg-white-0"}`}
            >
              {on ? <Icon name="check-line" className="text-[16px] leading-[18px] text-primary-dark" /> : null}
              <Text className={`text-label-sm ${on ? "text-primary-dark" : "text-text-strong-950"}`}>{f}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Counts({ title, items }: { title: string; items: FoodCount[] }) {
  if (!items.length) return null;
  return (
    <View className="gap-1">
      <Text className="text-label-sm text-text-sub-600">{title}</Text>
      <Text className="text-paragraph-md text-text-strong-950">{items.map((f) => `${f.label} · ${f.count}`).join("   ")}</Text>
    </View>
  );
}
