import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { router, Stack, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import type { AskDibbyAnswer, AskDibbyKind, AskDibbyMenu } from "@dibs/shared/api";
import { REFINE_COPY, type AskKind, type Refine } from "@dibs/shared/ask-dibby";
import { AI_CONSENT_ASK, AiConsent, hasAiConsent } from "@/components/dibby/ai-consent";
import { DibbyHero } from "@/components/dibby/hero";
import { Choice, Option, Thinking, usePace, type Pose } from "@/components/dibby/flow";
import { PlacePhoto, placeLine } from "@/components/dibby/place";
import * as Button from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { glyphs } from "@/components/ui/icon-glyphs";
import { toast } from "@/components/ui/toast";
import { ApiError, askDibby, askDibbyAct, getAskMenu } from "@/lib/api";
import { locate } from "@/lib/locate";
import { usePlace } from "@/lib/places";
import { useColour } from "@/lib/theme";

// Ask Dibby (P-ARV-8): one request, one answer, on its own screen. Not a chat: you ask, Dibby
// thinks, the answer takes over the screen with one thing to do about it. Nothing reaches the
// plan or its chat until you tap that; then one line in the chat says what Dibby did and who asked.

const ICON: Record<AskKind, IconName> = {
  spots: "map-pin-line",
  pick: "thumb-up-line",
  catch_up: "time-line",
  know: "information-line",
  share: "chat-smile-2-line",
  day: "calendar-check-line",
  nudge: "notification-3-line",
  next: "repeat-line",
  auto: "sparkling-line",
  answer: "question-answer-line",
};

const DONE: Record<string, string> = { add_spots: "Added to the vote", lock: "Locked in", vote: "Voted", day: "Day's set", nudge: "Nudged" };

/** The group chat message, shared from the device. Nothing's posted to the plan. */
const shareMessage = (m: { text: string; url: string }) =>
  Share.share(Platform.OS === "ios" ? { message: m.text, url: m.url } : { message: `${m.text}\n${m.url}` }).catch(() => {});

const copyMessage = async (m: { text: string; url: string }) => {
  await Clipboard.setStringAsync(`${m.text}\n${m.url}`);
  Haptics.selectionAsync();
  toast.success("Copied. Paste it in the group chat");
};

/** Add a refine to the ask. Same spot and Somewhere new replace each other. */
const swap = (refines: Refine[], r: Refine): Refine[] => {
  const pair: Refine[] = ["same_spot", "somewhere_new"];
  return [...new Set([...refines.filter((x) => !pair.includes(r) || !pair.includes(x)), r])];
};

type Asked = { kind: AskDibbyKind; text: string; refines: Refine[]; skip: string[]; area?: string };
type Screen =
  | { at: "menu" }
  | { at: "thinking"; ask: Asked }
  | { at: "answer"; ask: Asked; answer: AskDibbyAnswer };

export default function AskDibby() {
  // `text`: what followed @dibby in the chat, filled in here.
  const { slug, text } = useLocalSearchParams<{ slug: string; text?: string }>();
  const insets = useSafeAreaInsets();
  const pace = usePace();
  const spinner = useColour("primary-base");
  const caret = useColour("primary-base");
  const [menu, setMenu] = useState<AskDibbyMenu | null>(null);
  const [screen, setScreen] = useState<Screen>({ at: "menu" });
  const [typed, setTyped] = useState(typeof text === "string" ? text.slice(0, 300) : "");
  const [consentFor, setConsentFor] = useState<Asked | null>(null);
  const [busy, setBusy] = useState(false);

  const close = useCallback(() => (router.canGoBack() ? router.back() : router.replace(`/p/${slug}`)), [slug]);

  useEffect(() => {
    getAskMenu(slug)
      .then(setMenu)
      .catch((e: Error) => {
        toast.error(e.message);
        close();
      });
  }, [slug, close]);

  const run = useCallback(
    async (ask: Asked, allowed = false) => {
      // Nothing goes to the AI without their OK (Apple 5.1.2(i)). Asked once, remembered.
      if (!allowed && !(await hasAiConsent())) {
        setConsentFor(ask);
        return;
      }
      setScreen({ at: "thinking", ask });
      try {
        const near = ask.kind === "spots" || ask.kind === "auto" ? await locate({ ask: false }) : null;
        const answer = await askDibby(slug, { kind: ask.kind, text: ask.text, refines: ask.refines, skip: ask.skip, area: ask.area, near });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        // A freeform ask carries on as the request Dibby picked, so its refine chips work.
        setScreen({ at: "answer", ask: ask.kind === "auto" ? { ...ask, kind: answer.kind } : ask, answer });
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : "brb, Dibby's having a moment. Try again in a sec.");
        setScreen({ at: "menu" });
      }
    },
    [slug]
  );

  const refine = (r: Refine) => {
    if (screen.at !== "answer") return;
    const { ask, answer } = screen;
    // Try again skips what Dibby just showed; the others add to the ask.
    const shown = answer.places?.map((p) => p.place_id) ?? (answer.pick ? [answer.pick.option_id] : answer.day ? [answer.day.ref] : []);
    run({ ...ask, refines: r === "again" ? ask.refines : swap(ask.refines, r), skip: [...ask.skip, ...shown] });
  };

  const take = async () => {
    if (screen.at !== "answer" || !screen.answer.action || busy) return;
    const { answer } = screen;
    if (answer.action!.kind === "share") {
      if (answer.message) await shareMessage(answer.message);
      return;
    }
    if (answer.action!.kind === "next") {
      // Opens make-a-plan, filled in. Nothing's made until they finish it.
      const n = answer.next;
      router.replace({
        pathname: "/new",
        params: { ...(n?.crew_id ? { crew: n.crew_id } : {}), ...(n?.place_name ? { place_name: n.place_name } : {}), ...(n?.place_id ? { place_id: n.place_id } : {}) },
      });
      return;
    }
    setBusy(true);
    try {
      const kind = answer.action!.kind;
      if (kind === "add_spots") await askDibbyAct(slug, { action: "add_spots", place_ids: (answer.places ?? []).map((p) => p.place_id) });
      else if (kind === "day") await askDibbyAct(slug, { action: "day", day_source: answer.day!.source, day_ref: answer.day!.ref });
      else if (kind === "nudge") await askDibbyAct(slug, { action: "nudge" });
      else if (kind === "lock" || kind === "vote") await askDibbyAct(slug, { action: kind, option_id: answer.pick!.option_id });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success(DONE[kind] ?? "Done");
      close();
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };

  // What Dibby's saying, and how he's standing while he says it.
  const [pose, heading]: [Pose, string] =
    screen.at === "menu"
      ? ["hi", menu && !menu.can_ask ? (menu.note ?? "Dibby can't help with this one.") : "What can I do for you?"]
      : screen.at === "thinking"
        ? ["think", "On it…"]
        : [screen.answer.question ? "shrug" : "point", screen.answer.question?.text ?? screen.answer.line];

  return (
    <View className="flex-1 bg-bg-white-0" style={{ paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View className="mt-2 h-12 flex-row items-center px-2">
        <Button.Root
          variant="neutral"
          mode="ghost"
          iconOnly
          accessibilityLabel={screen.at === "answer" ? "Ask something else" : "Close"}
          onPress={() => (screen.at === "answer" ? setScreen({ at: "menu" }) : close())}
          disabled={busy}
        >
          <Button.Icon name={screen.at === "answer" ? "arrow-left-line" : "close-line"} />
        </Button.Root>
      </View>
      <View className="px-4 pt-2">
        <DibbyHero pose={pose} question={heading} size={112} />
      </View>

      <ScrollView className="flex-1" contentContainerClassName="gap-6 px-4 pb-6 pt-6" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {!menu ? (
          <ActivityIndicator color={spinner} />
        ) : screen.at === "menu" ? (
          menu.can_ask ? (
            <Animated.View entering={pace.reduce ? undefined : FadeInDown.duration(320)} className="gap-3">
              <View className="flex-row items-end gap-2 pb-2">
                <TextInput
                  value={typed}
                  onChangeText={setTyped}
                  placeholder="Ask me anything…"
                  maxLength={300}
                  selectionColor={caret}
                  accessibilityLabel="Ask Dibby anything"
                  returnKeyType="send"
                  submitBehavior="blurAndSubmit"
                  onSubmitEditing={() => typed.trim() && run({ kind: "auto", text: typed, refines: [], skip: [] })}
                  className="min-w-0 flex-1 border-b-2 border-primary-base py-2 font-title text-[22px] leading-[28px] text-text-strong-950"
                />
                <Button.Root iconOnly accessibilityLabel="Ask" disabled={!typed.trim()} onPress={() => run({ kind: "auto", text: typed, refines: [], skip: [] })}>
                  <Button.Icon name="arrow-up-line" />
                </Button.Root>
              </View>
              <Text className="text-label-sm text-text-sub-600">Or tap one</Text>
              {menu.asks.map((a) => (
                <Option
                  key={a.kind}
                  title={a.label}
                  body={a.hint}
                  icon={ICON[a.kind]}
                  onPress={() => run({ kind: a.kind, text: typed, refines: [], skip: [] })}
                />
              ))}
            </Animated.View>
          ) : null
        ) : screen.at === "thinking" ? (
          <View className="items-center pt-6">
            <Thinking />
          </View>
        ) : (
          <Answer answer={screen.answer} onRefine={refine} onArea={(area) => run({ ...screen.ask, area })} />
        )}
      </ScrollView>

      {screen.at === "answer" && screen.answer.action ? (
        <View className="px-4 pt-3" style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
          <Button.Root size="large" block onPress={take} disabled={busy}>
            {busy ? <ActivityIndicator color="white" /> : screen.answer.action.label}
          </Button.Root>
        </View>
      ) : screen.at === "answer" && !screen.answer.question ? (
        <View className="px-4 pt-3" style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
          <Button.Root variant="neutral" mode="stroke" size="large" block onPress={close}>
            Done
          </Button.Root>
        </View>
      ) : null}

      <AiConsent
        open={consentFor !== null}
        onOpenChange={(o) => !o && setConsentFor(null)}
        onAllow={() => {
          const ask = consentFor;
          setConsentFor(null);
          if (ask) run(ask, true);
        }}
        body={AI_CONSENT_ASK}
      />
    </View>
  );
}

/** The answer: places, the pick, or just Dibby's line (the heading), then the refine chips. */
function Answer({ answer, onRefine, onArea }: { answer: AskDibbyAnswer; onRefine: (r: Refine) => void; onArea: (area: string) => void }) {
  const pace = usePace();
  const enter = pace.reduce ? undefined : FadeInDown.duration(320);
  return (
    <Animated.View entering={enter} className="gap-6">
      {answer.question ? (
        <View className="flex-row flex-wrap gap-2">
          {answer.question.chips.map((c) => (
            <Choice key={c} label={c} onPress={() => onArea(c)} />
          ))}
        </View>
      ) : null}
      {answer.places?.length ? (
        <View className="gap-3">
          {answer.places.map((p, i) => (
            <Animated.View key={p.place_id} entering={pace.reduce ? undefined : FadeIn.duration(220).delay(i * 80)}>
              <PlaceRow placeId={p.place_id} name={p.name} address={p.address} />
            </Animated.View>
          ))}
        </View>
      ) : null}
      {answer.pick ? <PlaceRow placeId={answer.pick.place_id} name={answer.pick.label} address={null} big /> : null}
      {answer.facts?.length ? (
        <View className="gap-4">
          {answer.facts.map((f, i) => (
            <View key={i} className="flex-row items-start gap-3">
              <Icon name={f.icon in glyphs ? (f.icon as IconName) : "information-line"} className="mt-0.5 text-[20px] text-primary-base" />
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="text-label-md text-text-strong-950">{f.text}</Text>
                {f.sub ? <Text className="text-paragraph-sm text-text-sub-600">{f.sub}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {answer.directions ? (
        <View className="flex-row">
          <Button.Root variant="neutral" mode="stroke" size="medium" onPress={() => Linking.openURL(answer.directions!)}>
            <Button.Icon name="direction-line" />
            Open in Maps
          </Button.Root>
        </View>
      ) : null}
      {answer.message ? (
        <View className="items-start gap-2 rounded-lg border border-stroke-soft-200 bg-bg-weak-50 p-4">
          <Text selectable className="text-paragraph-md text-text-strong-950">
            {answer.message.text}
          </Text>
          <Text selectable className="text-paragraph-sm text-text-sub-600">
            {answer.message.url}
          </Text>
          <Button.Root variant="neutral" mode="ghost" size="small" onPress={() => copyMessage(answer.message!)}>
            <Button.Icon name="file-copy-line" />
            Copy
          </Button.Root>
        </View>
      ) : null}
      {answer.refines.length ? (
        <View className="flex-row flex-wrap gap-2" accessibilityLabel="Change the answer">
          {answer.refines.map((r) => (
            <Choice key={r} label={REFINE_COPY[r].label} icon={r === "again" ? "refresh-line" : undefined} onPress={() => onRefine(r)} />
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

/** One place Dibby's showing: Google's photo and line when it's on the map, else just the name. */
function PlaceRow({ placeId, name, address, big }: { placeId: string | null; name: string; address: string | null; big?: boolean }) {
  const info = usePlace(placeId);
  const line = placeLine(info) ?? info?.address ?? address;
  return (
    <Pressable accessibilityRole="text" className="flex-row items-center gap-3 rounded-lg border border-stroke-soft-200 bg-bg-white-0 p-3">
      <PlacePhoto place={info} className={big ? "size-20 rounded-md" : "size-14 rounded-md"} big={big} />
      <View className="min-w-0 flex-1 gap-0.5">
        <Text className="font-title text-[18px] leading-[24px] text-text-strong-950" numberOfLines={2}>
          {name}
        </Text>
        {line ? (
          <Text className="text-paragraph-sm text-text-sub-600" numberOfLines={2}>
            {line}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
