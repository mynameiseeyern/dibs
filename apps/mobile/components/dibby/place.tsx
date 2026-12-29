// Places in the app: the web's Google place cards (components/PlaceCard.tsx, PlaceDetailsSheet.tsx)
// and its map picker (components/PlacePicker.tsx), built on the server's Places routes so the
// Google key never reaches the phone. Cards load once per session (lib/places.ts), and only the
// place ID is ever kept (Places terms). A place typed in shows its name and address instead.

import { useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Linking, Pressable, Text, TextInput, View } from "react-native";
import { Image } from "expo-image";
import type { PlaceHit, PlaceInfo } from "@dibs/shared/api";
import * as Button from "@/components/ui/button";
import * as Hint from "@/components/ui/hint";
import { Icon } from "@/components/ui/icon";
import * as Input from "@/components/ui/input";
import * as Label from "@/components/ui/label";
import * as LinkButton from "@/components/ui/link-button";
import * as Modal from "@/components/ui/modal";
import { searchPlaces } from "@/lib/api";
import { locate, locationBlocked, type Coords } from "@/lib/locate";
import { useColour } from "@/lib/theme";
import { cn } from "@/utils/cn";

/** "★ 4.5 (1,203) · $$ · Thai restaurant", whatever Google knows. */
export function placeLine(p: Pick<PlaceInfo, "rating" | "ratings" | "price" | "kind"> | null): string | null {
  if (!p) return null;
  const parts = [
    p.rating ? `★ ${p.rating.toFixed(1)}${p.ratings ? ` (${p.ratings.toLocaleString("en-AU")})` : ""}` : null,
    p.price ? "$".repeat(p.price) : null,
    p.kind,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/** The place's first Google photo, or a map pin on a soft square while it loads (or for a typed-in place). */
export function PlacePhoto({ place, className, big }: { place: PlaceInfo | null; className?: string; big?: boolean }) {
  return (
    <View className={cn("items-center justify-center overflow-hidden bg-bg-weak-50", className)}>
      {place?.photo ? (
        <Image source={{ uri: place.photo.uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={200} accessible={false} />
      ) : (
        <Icon name="map-pin-2-line" className={big ? "text-[32px] leading-[32px] text-primary-base" : "text-[22px] leading-[22px] text-primary-base"} />
      )}
    </View>
  );
}

// Tapping a place opens its full-screen page (place-page.tsx).
export { PlaceSheet, type PlaceAction } from "./place-page";

export type PlacePick = { kind: "map"; place: PlaceHit } | { kind: "typed"; name: string; address: string };

/**
 * Find a place: search Google's businesses (through the server), or type one in (someone's
 * place, a spot in a park). The web's PlacePicker, as a bottom sheet.
 */
export function PlacePicker({
  open,
  onOpenChange,
  onPick,
  area,
  title = "Add a place",
  examples = "Thai, bowling, Bondi Icebergs",
  busy,
  error,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (pick: PlacePick) => void;
  /** The plan's area, to search near it. */
  area?: string | null;
  title?: string;
  /** What to search for, in the empty box: "A track, a park, a lookout…" for a walk (`briefFor`). */
  examples?: string;
  busy?: boolean;
  error?: string | null;
}) {
  const [typing, setTyping] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PlaceHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const seq = useRef(0);
  const spinner = useColour("primary-base");
  const search = useRef<ComponentRef<typeof TextInput>>(null);
  // Where you are, asked for when the sheet opens (the first time, iOS shows its prompt). The
  // plan's area wins when it has one. Without either, the server uses the city the request comes from.
  const [coords, setCoords] = useState<Coords | null>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!open || area) return;
    let live = true;
    locate({ ask: true }).then(async (c) => {
      if (!live) return;
      setCoords(c);
      setBlocked(!c && (await locationBlocked()));
    });
    return () => {
      live = false;
    };
  }, [open, area]);

  // Focus the search once the sheet has slid up (SheetFrame takes 250ms), not as it mounts: the
  // keyboard arriving first meant the sheet missed it and sat hidden behind the keyboard, leaving
  // just the dimmed page until something made it measure again (TestFlight, Nov 2026).
  useEffect(() => {
    if (!open || typing) return;
    const t = setTimeout(() => search.current?.focus(), 320);
    return () => clearTimeout(t);
  }, [open, typing]);

  useEffect(() => {
    if (!open) {
      setQ("");
      setHits(null);
      setTyping(false);
      setProblem(null);
    }
  }, [open]);

  // Search as they type, a beat after they stop.
  useEffect(() => {
    if (typing || q.trim().length < 2) {
      setHits(null);
      return;
    }
    const n = ++seq.current;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const found = await searchPlaces(q.trim(), { area, coords });
        if (n === seq.current) {
          setHits(found);
          setProblem(null);
        }
      } catch (e) {
        if (n === seq.current) setProblem((e as Error).message);
      } finally {
        if (n === seq.current) setSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [q, typing, area, coords]);

  return (
    <Modal.Root open={open} onOpenChange={onOpenChange}>
      <Modal.Content>
        <Modal.Header title={title} description={
            typing
              ? "Someone's place, a spot in a park: anything that's not on the map."
              : area
                ? `Searching around ${area}.`
                : coords
                  ? "Real places near you, open now."
                  : "Real places nearby, open now."
          } />
        <Modal.Body>
          {typing ? (
            <View className="gap-3">
              <View className="gap-1">
                <Label.Root>Place</Label.Root>
                <Input.Root>
                  <Input.Wrapper>
                    <Input.Icon name="map-pin-line" />
                    <Input.Input value={name} onChangeText={setName} placeholder="Mr Wong, or Jess's place" maxLength={80} autoFocus />
                  </Input.Wrapper>
                </Input.Root>
                <Text className="text-paragraph-xs text-text-soft-400">Anyone with the link sees the name.</Text>
              </View>
              <View className="gap-1">
                <Label.Root>
                  Address <Text className="text-text-sub-600">(optional)</Text>
                </Label.Root>
                <Input.Root>
                  <Input.Wrapper>
                    <Input.Input value={address} onChangeText={setAddress} placeholder="3 Bridge Lane, Sydney" maxLength={160} />
                  </Input.Wrapper>
                </Input.Root>
                <Text className="text-paragraph-xs text-text-soft-400">Only people in the plan see this.</Text>
              </View>
            </View>
          ) : (
            <View className="gap-2">
              <Input.Root>
                <Input.Wrapper>
                  <Input.Icon name="search-line" />
                  <Input.Input ref={search} value={q} onChangeText={setQ} placeholder={examples} autoCorrect={false} returnKeyType="search" />
                </Input.Wrapper>
              </Input.Root>
              {blocked && !area ? (
                <Pressable accessibilityRole="button" onPress={() => Linking.openSettings()} className="min-h-11 flex-row items-center gap-2 active:opacity-70">
                  <Icon name="map-pin-line" className="text-[16px] leading-[18px] text-text-sub-600" />
                  <Text className="flex-1 text-paragraph-xs text-text-sub-600">
                    Location&apos;s off, so this searches roughly where you are. <Text className="text-label-xs text-primary-base">Turn it on</Text>
                  </Text>
                </Pressable>
              ) : null}
              {searching && !hits ? <ActivityIndicator color={spinner} className="py-4" /> : null}
              {problem ? <Text className="text-paragraph-sm text-text-sub-600">{problem}</Text> : null}
              {hits && hits.length === 0 ? <Text className="py-2 text-paragraph-sm text-text-sub-600">Nothing open by that name. Try another word, or type it in.</Text> : null}
              {hits?.map((h, i) => (
                <Pressable
                  key={h.place_id}
                  accessibilityRole="button"
                  accessibilityLabel={`${h.name}${h.address ? `, ${h.address}` : ""}`}
                  disabled={busy}
                  onPress={() => onPick({ kind: "map", place: h })}
                  className={cn("flex-row items-center gap-3 py-3 active:opacity-70", i > 0 && "border-t border-stroke-soft-200")}
                >
                  <View className="size-10 items-center justify-center rounded-md bg-bg-weak-50">
                    <Icon name="map-pin-2-line" className="text-[20px] leading-[20px] text-primary-base" />
                  </View>
                  <View className="flex-1 gap-0.5">
                    <Text numberOfLines={1} className="text-label-md text-text-strong-950">
                      {h.name}
                    </Text>
                    <Text numberOfLines={1} className="text-paragraph-xs text-text-sub-600">
                      {[h.rating ? `★ ${h.rating.toFixed(1)}` : null, h.kind, h.address].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                </Pressable>
              ))}
              {hits && hits.length > 0 ? <Text className="text-paragraph-xs text-text-soft-400">From Google Maps</Text> : null}
            </View>
          )}
          {error ? (
            <Hint.Root hasError>
              <Hint.Icon name="error-warning-fill" />
              {error}
            </Hint.Root>
          ) : null}
        </Modal.Body>
        <Modal.Footer>
          {typing ? (
            <Button.Root size="large" block disabled={busy || !name.trim()} onPress={() => onPick({ kind: "typed", name: name.trim(), address: address.trim() })}>
              {busy ? "Adding…" : "Use this place"}
            </Button.Root>
          ) : null}
          <LinkButton.Root variant="gray" className="self-center" onPress={() => setTyping(!typing)}>
            {typing ? "Search the map instead" : "Not on the map? Type it in"}
          </LinkButton.Root>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
}
