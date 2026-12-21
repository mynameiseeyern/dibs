import { forwardRef, useCallback, useMemo, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, FlatList, Image, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View, type ScrollViewProps } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import type { KeyboardChatScrollViewProps, KeyboardChatScrollViewRef } from "react-native-keyboard-controller";
import { keyboardController, useKeyboardFromEvents } from "@/lib/keyboard";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PlanDetail } from "@dibs/shared/api";
import { ChatMessage, ChatSystem, ChatTime, DibbyTyping } from "@/components/dibby/chat";
import { ReportSheet, type ReportTarget } from "@/components/dibby/report-sheet";
import { DIBBY } from "@/components/dibby/flow";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as Input from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { API_URL, dibbyAction, reactTo, sendMessage, toggleDibbyMute } from "@/lib/api";
import { locate } from "@/lib/locate";
import { AI_CONSENT_CHAT, AiConsent, hasAiConsent } from "@/components/dibby/ai-consent";
import * as LinkButton from "@/components/ui/link-button";
import { chatStamp } from "@/lib/dates";
import { withoutTag } from "@dibs/shared/ask-dibby";
import { ACTIVITY, NOTES_ONLY, NOTE_PLACEHOLDER } from "@dibs/shared/activity";

import { useColour } from "@/lib/theme";
import { usePlan } from "@/lib/use-plan";
import { MotionView } from "@/lib/motion";
import { PlacePhoto, PlaceSheet, placeLine } from "@/components/dibby/place";
import { usePlace } from "@/lib/places";

type Chat = NonNullable<PlanDetail["chat"]>;
type Msg = Chat["messages"][number];

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** A gap this long between messages gets a time stamp, like the web thread. */
const STAMP_GAP_MS = 15 * 60 * 1000;

/**
 * The plan's chat, laid out like the web's /p/[slug]/chat: a bar with the plan's name and the bell,
 * the pinned line (what, when, where, how many), the messages, and the composer at the bottom.
 * Anyone going reads it; posting needs an account (guests add their email right here).
 * Tag @dibby and Dibby replies in a few seconds: it only reads messages it's tagged in.
 *
 * The keyboard, like iMessage and WhatsApp: the composer rides on top of the system keyboard frame
 * by frame (react-native-keyboard-controller reads the native keyboard animation on iOS and
 * Android's WindowInsetsAnimation), the newest messages lift with it, and the thread behind dims
 * while you type. Swipe the thread down to put the keyboard away (interactive on iOS).
 * Builds from before the library was added (see lib/keyboard.ts) move the composer from the
 * keyboard's show and hide events instead, on the same timing.
 */
export default function PlanChatScreen() {
  // Scoped to this screen, so the rest of the app keeps its own keyboard handling.
  const KC = keyboardController;
  return KC ? (
    <KC.KeyboardProvider>
      <PlanChat />
    </KC.KeyboardProvider>
  ) : (
    <PlanChat />
  );
}

/** How far the composer's bottom padding sits above the keyboard while it's up. */
const KEYBOARD_GAP = 12;

function PlanChat() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const spinner = useColour("primary-base");
  const { state, apply, refresh } = usePlan(slug);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  // An @dibby message waits here while we ask before it goes to the AI (ARV-59, Apple 5.1.2(i)).
  const [consentFor, setConsentFor] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<string | null>(null);

  // The composer's bottom padding clears the home indicator; once the keyboard's up it only needs a
  // small gap, so the composer (and the messages with it) rise by the keyboard less that difference.
  const bottom = Math.max(insets.bottom, KEYBOARD_GAP);
  const lift = bottom - KEYBOARD_GAP;
  const scroller = useCallback((props: ScrollViewProps) => <ChatScroll {...props} offset={lift} />, [lift]);
  const KC = keyboardController;
  const events = useKeyboardFromEvents(!KC);

  const detail = state.kind === "ok" ? state.detail : null;
  const messages = useMemo(() => detail?.chat?.messages ?? [], [detail]);
  // Newest first for the inverted list; bursts and time stamps worked out oldest first.
  const rows = useMemo(() => {
    const out = messages.map((m, i) => {
      const prev = messages[i - 1];
      const stamp = !prev || Date.parse(m.at) - Date.parse(prev.at) > STAMP_GAP_MS ? chatStamp(m.at) : null;
      return { m, stamp, first: Boolean(stamp) || !prev || prev.author !== m.author || prev.kind !== m.kind };
    });
    return out.reverse();
  }, [messages]);

  if (!detail) return <ActivityIndicator className="flex-1" color={spinner} />;
  const { me, chat } = detail;
  // Activity (ARV-172): only hosts post notes. `can_note` is missing on older servers, where the composer stays as it was.
  const activity = me?.can_note !== undefined;
  const canPost = Boolean((activity ? me?.can_note : me?.canPost) && me?.access === "full");

  async function send(allowed = false) {
    const body = (consentFor ?? draft).trim();
    if (!body || sending) return;
    const tagged = /(^|\s)@dibby\b/i.test(body);
    // @dibby doesn't go in the chat any more: it opens Ask Dibby with the rest filled in (P-ARV-8).
    if (tagged) {
      setDraft("");
      router.push({ pathname: "/p/[slug]/ask", params: { slug, text: withoutTag(body) } });
      return;
    }
    const ok = tagged && (allowed || (await hasAiConsent()));
    if (tagged && !ok) {
      setConsentFor(body);
      return;
    }
    setConsentFor(null);
    setSending(body);
    setDraft("");
    Haptics.selectionAsync();
    try {
      // Dibby looks near you if you've already let the app see where you are (no prompt mid-chat).
      apply(await sendMessage(slug, body, ok, ok ? await locate({ ask: false }) : null));
    } catch (e) {
      setDraft(body);
      toast.error((e as Error).message);
    } finally {
      setSending(null);
    }
  }

  async function mute() {
    Haptics.selectionAsync();
    try {
      apply(await toggleDibbyMute(slug));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function dibby(id: string, action: "make" | "skip" | "undo") {
    Haptics.selectionAsync();
    try {
      apply(await dibbyAction(slug, id, action));
      if (action === "make") toast.success("It's set up", { description: "Everyone from here is invited. Open it under Dibby's reply." });
      if (action === "undo") toast.success("Taken off the vote");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function react(id: string, emoji: string) {
    Haptics.selectionAsync();
    try {
      apply(await reactTo(slug, id, emoji));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const footer = !chat ? (
    <Text className="text-paragraph-sm text-text-sub-600">{me?.note ?? "Join the plan to see the chat."}</Text>
  ) : me?.access === "read" ? (
    <ReadOnly note={me.note ?? "Say you're in to chat."} />
  ) : me?.access !== "full" ? (
    <Text className="text-paragraph-sm text-text-sub-600">{me?.note ?? "Say you're in to chat."}</Text>
  ) : activity && !canPost && !(me.host && !me.canPost) ? (
    <TalkItOut
      onShare={() => {
        const message = detail.plan.share_text ?? `${detail.plan.title}\n${API_URL}/p/${slug}`;
        Share.share({ message }).catch(() => {});
      }}
      onAsk={detail.can_ask_dibby ? () => router.push(`/p/${slug}/ask`) : null}
    />
  ) : !me.canPost ? (
    <EmailGate slug={slug} />
  ) : (
    <Composer
      placeholder={activity ? NOTE_PLACEHOLDER : undefined}
      value={draft}
      onChange={setDraft}
      onSend={() => send()}
      onAsk={() => {
        const text = withoutTag(draft);
        setDraft("");
        router.push({ pathname: "/p/[slug]/ask", params: { slug, text } });
      }}
      busy={Boolean(sending)}
    />
  );

  const empty = rows.length === 0 && !sending;
  const thread = (
    <View className="flex-1">
      {chat?.summary ? (
        <View className="flex-row items-center gap-2 border-b border-stroke-soft-200 bg-bg-weak-50 px-4 py-2">
          <Icon name="pushpin-2-line" className="text-[20px] leading-[20px] text-primary-base" />
          <Text className="flex-1 font-sans-medium text-[14px] leading-[20px] text-text-sub-600">{chat.summary}</Text>
        </View>
      ) : null}
      {empty ? (
        // Outside the list: an inverted FlatList draws its empty state upside down on some versions.
        <View className="flex-1 items-center px-4 py-8">
          <Image source={DIBBY.look} accessibilityIgnoresInvertColors style={{ width: 80, height: 80 }} resizeMode="contain" />
          <Text className="mt-2 text-center text-paragraph-sm text-text-sub-600">
            {activity ? "Nothing yet. Who's in, what's picked and notes from the hosts show up here." : `Nothing yet. ${canPost ? "Try “@dibby find us somewhere cheap”." : ""}`}
          </Text>
        </View>
      ) : null}
      <FlatList
        style={empty ? { flexGrow: 0 } : undefined}
        inverted
        data={rows}
        keyExtractor={(r) => r.m.id}
        contentContainerClassName="gap-2 p-4"
        // Inverted: flex-end is the top, so a short chat starts under the pinned line like the web.
        contentContainerStyle={{ flexGrow: 1, justifyContent: "flex-end" }}
        keyboardShouldPersistTaps="handled"
        // Interactive needs the library: without it the composer only moves once the swipe lets go.
        keyboardDismissMode={KC && Platform.OS === "ios" ? "interactive" : "on-drag"}
        renderScrollComponent={KC ? scroller : undefined}
        ListHeaderComponent={
          sending ? (
            <View className="gap-2">
              <ChatMessage from="me">{sending}</ChatMessage>
              {/@dibby/i.test(sending) ? <DibbyTyping /> : null}
            </View>
          ) : undefined
        }
        renderItem={({ item: { m, first, stamp } }) => (
          <View className="gap-2">
            {stamp ? <ChatTime>{stamp}</ChatTime> : null}
            <Row m={m} first={first} options={chat?.react ?? []} onReact={(e) => react(m.id, e)} onReport={setReporting} onDibby={(a) => dibby(m.id, a)} />
          </View>
        )}
      />
      {KC ? <DimWithKeyboard /> : <Dim progress={events.progress} />}
    </View>
  );
  const bar = (
    <View className="gap-2 border-t border-stroke-soft-200 bg-bg-white-0 px-4 pt-3" style={{ paddingBottom: bottom }}>
      {footer}
    </View>
  );
  return (
    <View className="flex-1 bg-bg-white-0">
      <ChatBar title={detail.plan.title} muted={chat?.muted ?? null} onMute={mute} />
      <ReportSheet slug={slug} target={reporting} onClose={() => setReporting(null)} onDone={refresh} />
      <AiConsent open={consentFor !== null} onOpenChange={(o) => !o && setConsentFor(null)} onAllow={() => send(true)} body={AI_CONSENT_CHAT} />
      {KC ? (
        <>
          {thread}
          <KC.KeyboardStickyView offset={{ closed: 0, opened: lift }}>{bar}</KC.KeyboardStickyView>
        </>
      ) : (
        <>
          {thread}
          {bar}
          <Lift height={events.height} less={lift} />
        </>
      )}
    </View>
  );
}

/** The thread's scroll view: lifts the newest messages with the keyboard, in step with the composer. */
// Only rendered when keyboardController is there.
const ChatScroll = forwardRef<KeyboardChatScrollViewRef, ScrollViewProps & KeyboardChatScrollViewProps>((props, ref) => {
  const Scroll = keyboardController!.KeyboardChatScrollView;
  return <Scroll ref={ref} inverted automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never" {...props} />;
});
ChatScroll.displayName = "ChatScroll";

/**
 * The thread dims as the keyboard comes up, so what you're typing is the focus. It follows the
 * keyboard's own progress, so it fades in and out exactly with it. Touches pass through: you can
 * still scroll, react, and swipe the keyboard away.
 */
function DimWithKeyboard() {
  const { progress } = keyboardController!.useReanimatedKeyboardAnimation();
  const style = useAnimatedStyle(() => ({ opacity: progress.value * DIM }));
  return (
    <MotionView pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <View className="flex-1 bg-overlay" />
    </MotionView>
  );
}

/** Older builds: the same dim, from the keyboard's events (useKeyboardFromEvents). */
function Dim({ progress }: { progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: progress.value * DIM }));
  return (
    <MotionView pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <View className="flex-1 bg-overlay" />
    </MotionView>
  );
}

/**
 * Older builds: room under the composer as tall as the keyboard (less the home-indicator padding
 * it already has), so the composer rises as one piece and the thread above shrinks, keeping the
 * newest messages just above it.
 */
function Lift({ height, less }: { height: SharedValue<number>; less: number }) {
  const style = useAnimatedStyle(() => ({ height: Math.max(0, height.value - less) }));
  return <MotionView style={style} />;
}

/** How much of the overlay scrim the dim uses: lighter than a sheet's, the thread stays readable. */
const DIM = 0.6;

/** The web's Activity topbar: round back button, the plan's name with "Activity" under it, and the bell. */
function ChatBar({ title, muted, onMute }: { title: string; muted: boolean | null; onMute: () => void }) {
  const insets = useSafeAreaInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  return (
    <View style={{ paddingTop: insets.top + 8 }} className="flex-row items-center gap-3 border-b border-stroke-soft-200 bg-bg-white-0 px-3 pb-2">
      <Button.Root variant="neutral" mode="lighter" iconOnly accessibilityLabel={`Back to ${title}`} onPress={back}>
        <Button.Icon name="arrow-left-line" />
      </Button.Root>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} accessibilityRole="header" className="text-label-lg text-text-strong-950">
          {title}
        </Text>
        <Text className="text-paragraph-xs text-text-sub-600">{ACTIVITY}</Text>
      </View>
      {muted !== null ? (
        <Button.Root
          variant="neutral"
          mode="ghost"
          iconOnly
          accessibilityLabel={muted ? "Show Dibby's nudges" : "Mute Dibby's nudges"}
          accessibilityState={{ checked: muted }}
          onPress={onMute}
        >
          <Button.Icon name={muted ? "notification-off-line" : "notification-3-line"} />
        </Button.Root>
      ) : null}
    </View>
  );
}

/** The web's Composer: Ask Dibby above the input (where a thumb finds it), then the input and send. */
function Composer({
  value,
  onChange,
  onSend,
  onAsk,
  busy,
  placeholder,
}: {
  value: string;
  onChange: (t: string) => void;
  onSend: () => void;
  onAsk: () => void;
  busy: boolean;
  placeholder?: string;
}) {
  const tagging = /(^|\s)@dibby\b/i.test(value);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <>
      {!tagging ? (
        <Button.Root
          variant="primary"
          mode="lighter"
          size="small"
          // Straight to Ask Dibby, with whatever's typed so far.
          onPress={onAsk}
        >
          <Button.Icon name="sparkling-line" />
          Ask Dibby
        </Button.Root>
      ) : null}
      <View className="flex-row gap-2">
        <Input.Root className="min-w-0 flex-1">
          <Input.Wrapper>
            <Input.Input
              ref={input}
              value={value}
              onChangeText={onChange}
              placeholder={placeholder ?? "Message, or @dibby…"}
              accessibilityLabel="Message"
              maxLength={2000}
              returnKeyType="send"
              submitBehavior="submit"
              onSubmitEditing={onSend}
            />
          </Input.Wrapper>
        </Input.Root>
        <Button.Root iconOnly accessibilityLabel="Send" disabled={busy || !value.trim()} onPress={onSend}>
          <Button.Icon name="send-plane-2-fill" />
        </Button.Root>
      </View>
      {tagging ? (
        <View className="flex-row items-center gap-1">
          <Icon name="map-pin-line" className="text-[14px] leading-[14px] text-text-sub-600" />
          <Text className="flex-1 text-paragraph-xs text-text-sub-600">Send opens Ask Dibby with this filled in. Nothing goes in the chat.</Text>
        </View>
      ) : null}
    </>
  );
}

/**
 * Where the composer was, for everyone but the hosts (Activity, ARV-172; the web's TalkItOut):
 * talking it out happens in the group chat, so this hands the plan to it, and Ask Dibby is a tap away.
 */
function TalkItOut({ onShare, onAsk }: { onShare: () => void; onAsk: (() => void) | null }) {
  return (
    <View className="gap-2">
      <Text className="text-paragraph-sm text-text-sub-600">{NOTES_ONLY}</Text>
      <View className="flex-row flex-wrap gap-2">
        <Button.Root size="medium" onPress={onShare}>
          <Button.Icon name="share-forward-line" />
          Share to the group chat
        </Button.Root>
        {onAsk ? (
          <Button.Root variant="neutral" mode="stroke" size="medium" onPress={onAsk}>
            <Button.Icon name="sparkling-line" />
            Ask Dibby
          </Button.Root>
        ) : null}
      </View>
    </View>
  );
}

/** Where a guest's composer would be: an email is all it takes to chat (the web's ChatEmailGate). */
function EmailGate({ slug }: { slug: string }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  function go() {
    const e = email.trim().toLowerCase();
    if (!EMAIL.test(e)) return setError("That email doesn't look right.");
    setError(null);
    router.push({ pathname: "/sign-in", params: { email: e, next: `/p/${slug}/chat` } });
  }
  return (
    <>
      <View>
        <Text accessibilityRole="header" className="text-label-sm text-text-strong-950">
          Want to say something?
        </Text>
        <Text className="text-paragraph-sm text-text-sub-600">Add your email to post notes for everyone. One sign-in link, no password.</Text>
      </View>
      <View className="flex-row gap-2">
        <Input.Root hasError={Boolean(error)} className="min-w-0 flex-1">
          <Input.Wrapper>
            <Input.Input
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              accessibilityLabel="Email"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={go}
            />
          </Input.Wrapper>
        </Input.Root>
        <Button.Root onPress={go}>Send</Button.Root>
      </View>
      {error ? <Text className="text-paragraph-xs text-error-base">{error}</Text> : null}
    </>
  );
}

/** Maybe, not replied or waitlisted: a lock chip and why (the web's ReadOnlyComposer). */
function ReadOnly({ note }: { note: string }) {
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => toast.info(note)} className="min-h-11 flex-row items-center gap-2 self-start rounded-full bg-bg-weak-50 px-4">
        <Icon name="lock-line" className="text-[18px] leading-[18px] text-text-sub-600" />
        <Text className="text-label-sm text-text-sub-600">Read only</Text>
      </Pressable>
      <Text className="text-paragraph-xs text-text-sub-600">{note}</Text>
    </>
  );
}

function Row({
  m,
  first,
  options,
  onReact,
  onReport,
  onDibby,
}: {
  m: Msg;
  first: boolean;
  options: string[];
  onReact: (emoji: string) => void;
  onReport: (t: ReportTarget) => void;
  onDibby: (action: "make" | "skip" | "undo") => Promise<void>;
}) {
  if (m.kind === "system") return <ChatSystem>{m.body}</ChatSystem>;
  const from = m.kind === "dibby" ? "dibby" : m.mine ? "me" : "them";
  const below = (
    <>
      {from === "dibby" ? <DibbyPlaces places={m.places ?? []} /> : null}
      {from === "dibby" ? <DibbyExtras m={m} onDibby={onDibby} /> : null}
      <Reactions all={m.reactions ?? []} options={options} onReact={onReact} />
    </>
  );
  const bubble = (
    <ChatMessage from={from} name={m.author ?? undefined} colour={m.colour ?? undefined} first={first} below={below}>
      {m.body}
    </ChatMessage>
  );
  // Someone else's message: long-press to report it or block them (Apple 1.2). Kept out of sight.
  if (from !== "them") return bubble;
  const open = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onReport({ kind: "message", id: m.id, name: m.author ?? "them" });
  };
  return (
    <Pressable
      onLongPress={open}
      delayLongPress={400}
      accessibilityActions={[{ name: "report", label: "Report or block" }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === "report" && open()}
    >
      {bubble}
    </Pressable>
  );
}

/**
 * The places Dibby put on the vote, as a row of tiles under its reply (the web's PlaceTiles):
 * photo, name, stars and price from Google. Tap one for the full place page.
 */
function DibbyPlaces({ places }: { places: NonNullable<Msg["places"]> }) {
  const [viewing, setViewing] = useState<{ place_id: string; name: string } | null>(null);
  if (places.length === 0) return null;
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2" contentContainerClassName="gap-2 pr-4" accessibilityLabel="Places Dibby found">
        {places.map((p) => (
          <PlaceTile key={p.place_id} place={p} onOpen={() => setViewing(p)} />
        ))}
      </ScrollView>
      <PlaceSheet open={viewing !== null} onOpenChange={(o) => !o && setViewing(null)} placeId={viewing?.place_id ?? null} name={viewing?.name ?? ""} address={null} action={null} />
    </>
  );
}

function PlaceTile({ place: p, onOpen }: { place: NonNullable<Msg["places"]>[number]; onOpen: () => void }) {
  const info = usePlace(p.place_id);
  const line = placeLine(info);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${p.name}${line ? `, ${line}` : ""}. ${p.on_vote ? "On the vote" : "Taken off the vote"}. Photos and details`}
      onPress={onOpen}
      className="w-44 overflow-hidden rounded-lg border border-stroke-soft-200 bg-bg-white-0 active:opacity-80"
    >
      <PlacePhoto place={info} className="h-24 w-full" />
      <View className="gap-0.5 p-2.5">
        <Text numberOfLines={1} className="text-label-sm text-text-strong-950">
          {p.name}
        </Text>
        {line ? (
          <Text numberOfLines={1} className="text-paragraph-xs text-text-sub-600">
            {line}
          </Text>
        ) : null}
        <Text className={p.on_vote ? "text-paragraph-xs text-primary-dark" : "text-paragraph-xs text-text-soft-400"}>{p.on_vote ? "On the vote" : "Taken off the vote"}</Text>
      </View>
    </Pressable>
  );
}

/**
 * Under Dibby's reply (ARV-59): Open for a plan it set up, the confirm card for one it drafted
 * (only for whoever asked; nothing's made until they say so), and Undo for its places.
 */
function DibbyExtras({ m, onDibby }: { m: Msg; onDibby: (action: "make" | "skip" | "undo") => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const act = async (a: "make" | "skip" | "undo") => {
    setBusy(true);
    await onDibby(a);
    setBusy(false);
  };
  const undo = m.undo ?? 0;
  if (!m.plan_link && !m.confirm && !undo) return null;
  return (
    <View className="mt-2 gap-2">
      {m.plan_link ? (
        <Button.Root size="small" className="self-start" onPress={() => router.push(`/p/${m.plan_link}`)}>
          <Button.Icon name="arrow-right-up-line" />
          Open the new plan
        </Button.Root>
      ) : null}
      {m.confirm ? (
        <View className="gap-1 rounded-lg border border-stroke-soft-200 bg-bg-white-0 p-3" accessibilityLabel={`New plan: ${m.confirm.title}`}>
          <Text className="text-label-sm text-text-strong-950">New plan: {m.confirm.title}</Text>
          {m.confirm.facts ? <Text className="text-paragraph-xs text-text-sub-600">{m.confirm.facts}</Text> : null}
          <Text className="text-paragraph-xs text-text-sub-600">Everyone here gets invited once you set it up.</Text>
          <View className="mt-2 flex-row gap-2">
            <Button.Root className="min-h-11" disabled={busy} onPress={() => act("make")}>
              Set it up
            </Button.Root>
            <Button.Root variant="neutral" mode="stroke" className="min-h-11" disabled={busy} onPress={() => act("skip")}>
              Not now
            </Button.Root>
          </View>
        </View>
      ) : null}
      {undo ? (
        <LinkButton.Root variant="gray" className="min-h-11 self-start" disabled={busy} onPress={() => act("undo")}>
          {undo === 1 ? "Undo this place" : "Undo these places"}
        </LinkButton.Root>
      ) : null}
    </View>
  );
}

/** Reaction chips under a message, and the picker for people who can react (the web's Reactions). */
function Reactions({ all, options, onReact }: { all: NonNullable<Msg["reactions"]>; options: string[]; onReact: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  const can = options.length > 0;
  if (all.length === 0 && !can) return null;
  return (
    <View className="mt-1 flex-row flex-wrap gap-1">
      {all.map((r) => (
        <Pressable
          key={r.emoji}
          disabled={!can}
          accessibilityRole="button"
          accessibilityLabel={`${r.emoji} ${r.count}${r.mine ? ", including you" : ""}`}
          accessibilityState={{ selected: r.mine }}
          onPress={() => onReact(r.emoji)}
          className={chip(r.mine)}
        >
          <Text className="font-sans-medium text-[14px] leading-[20px] text-text-sub-600">
            {r.emoji} {r.count}
          </Text>
        </Pressable>
      ))}
      {can ? (
        open ? (
          options.map((e) => (
            <Pressable key={e} accessibilityRole="button" accessibilityLabel={`React ${e}`} onPress={() => (setOpen(false), onReact(e))} className={chip(false)}>
              <Text className="text-[14px] leading-[20px]">{e}</Text>
            </Pressable>
          ))
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="React" onPress={() => setOpen(true)} className={chip(false)}>
            <Icon name="emotion-line" className="text-[18px] leading-[18px] text-text-sub-600" />
          </Pressable>
        )
      ) : null}
    </View>
  );
}

const chip = (mine: boolean) =>
  `min-h-11 min-w-11 flex-row items-center justify-center gap-1 rounded-full border px-2 ${mine ? "border-primary-base bg-primary-lighter" : "border-stroke-soft-200 bg-bg-white-0"}`;
