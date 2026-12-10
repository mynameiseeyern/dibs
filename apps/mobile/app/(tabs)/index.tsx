import { AppBar } from "@/components/dibby/app-bar";
import { useTabBar } from "@/components/dibby/tab-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import Reanimated from "react-native-reanimated";
import { Redirect, router, Stack, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { CREW_IN_MS, CrewScene, crewArrived } from "@/components/dibby/crew-scene";
import type { MyPlan } from "@dibs/shared/api";
import { DibbyHello } from "@/components/dibby/hello";
import { MotionView } from "@/lib/motion";
import { PushAsk } from "@/components/dibby/push-ask";
import { PlanCard, PlanCardSkeleton, type PlanFact } from "@/components/dibby/plan-card";
import * as Avatar from "@/components/ui/avatar";
import * as AvatarGroup from "@/components/ui/avatar-group";
import * as Badge from "@/components/ui/badge";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as LinkButton from "@/components/ui/link-button";
import { editPlan, getMyPlans, setRsvp } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { SwipeRow } from "@/components/dibby/swipe-row";
import { EmojiRain } from "@/components/dibby/emoji-rain";
import { UndoBar } from "@/components/dibby/undo-bar";
import { PlanPeek } from "@/components/dibby/plan-peek";
import { homeHeadline, type Headline as HomeHeadline } from "@/lib/home-headline";
import { CrewsStrip } from "@/components/dibby/crews-strip";
import { InboxRow } from "@/components/dibby/inbox-row";
import { Choice } from "@/components/dibby/flow";
import { useSession } from "@/lib/session";
import { whenLong } from "@/lib/dates";
import { useColour } from "@/lib/theme";

/**
 * New here: the intro, and one button to make a plan (no account needed). Once you've made or
 * joined a plan (as a guest or signed in): your plans.
 */
export default function Home() {
  const { state, hasGuestPass } = useSession();
  // Still working out who's here: Dibby and the crew, the same as the splash, nothing to tap yet.
  if (state.status === "loading") return <Welcome ready={false} />;
  if (state.status === "signedIn" && state.me && !state.me.name) return <Redirect href="/name" />;
  if (state.status === "signedIn" || hasGuestPass)
    return (
      <>
        <MyPlans signedIn={state.status === "signedIn"} />
        <Intro />
      </>
    );
  return <Welcome ready />;
}

/** Once per launch, whichever screen it's on. */
let introShown = false;

/**
 * Starting the app with plans: Dibby and the crew arrive (carrying on from the splash), then fade
 * away to your plans. Tap to skip. Not at all with Reduce Motion.
 */
function Intro() {
  const reduce = useReducedMotion();
  const page = useColour("bg-weak-50");
  const [gone, setGone] = useState(introShown || reduce);
  const opacity = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const leave = useCallback(() => {
    opacity.value = withTiming(0, { duration: 320 });
    setTimeout(() => setGone(true), 330);
  }, [opacity]);
  useEffect(() => {
    if (gone) return;
    introShown = true;
    const t = setTimeout(leave, (crewArrived() ? 300 : CREW_IN_MS) + 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (gone) return null;
  return (
    <MotionView style={[StyleSheet.absoluteFill, { backgroundColor: page }, style]}>
      <Pressable accessibilityLabel="Skip" style={StyleSheet.absoluteFill} onPress={leave} />
      <CrewScene />
    </MotionView>
  );
}

const MAKE = "Make plans";

/**
 * New here: Dibby in the middle with the group chat floating around him (carrying on from the splash, so
 * nothing moves when it hides), the name and what it's for under him, and one button to make a plan.
 * `ready` false while we're still working out who's here: just Dibby and the chat.
 */
function Welcome({ ready }: { ready: boolean }) {
  const reduce = useReducedMotion();
  const [hello, setHello] = useState(false);
  const buttons = useSharedValue(1);
  const buttonsStyle = useAnimatedStyle(() => ({ opacity: buttons.value }));
  // The words come in once the crew's arrived (straight away if they already had).
  const after = reduce ? 0 : crewArrived() ? 0 : CREW_IN_MS - 250;

  useEffect(() => {
    introShown = true;
  }, []);

  // Everything around Dibby fades and he says hi (hello.tsx), then it's on to the form.
  const start = () => {
    buttons.value = withTiming(0, { duration: 280 });
    setHello(true);
  };

  return (
    <View className="flex-1">
      <Stack.Screen options={{ headerShown: false }} />
            <CrewScene
        hideDibby={hello}
        focus={hello}
        below={
          ready ? (
            <MotionView entering={reduce ? undefined : FadeInDown.duration(420).delay(after)} pointerEvents="none" style={{ alignItems: "center", gap: 4, paddingHorizontal: 24 }}>
              <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-text-strong-950">
                dibby
              </Text>
              <Text className="max-w-[260px] text-center text-paragraph-lg text-text-sub-600">Plans that actually happen. Free, no account needed.</Text>
            </MotionView>
          ) : null
        }
      />
      {ready ? (
        <>
          <MotionView
            entering={reduce ? undefined : FadeIn.duration(360).delay(after + 200)}
            pointerEvents={hello ? "none" : "auto"}
            style={[{ position: "absolute", left: 0, right: 0, bottom: 0 }, buttonsStyle]}
          >
            <SafeAreaView edges={["bottom"]} className="gap-3 p-4">
              <Button.Root variant="dibs" size="large" block onPress={start}>
                {MAKE}
              </Button.Root>
              <LinkButton.Root variant="gray" className="self-center" onPress={() => router.push("/open")}>
                Got a plan link? Open it
              </LinkButton.Root>
              <LinkButton.Root variant="gray" className="self-center" onPress={() => router.push("/sign-in")}>
                Got an account? Sign in
              </LinkButton.Root>
            </SafeAreaView>
          </MotionView>
        </>
      ) : null}
      <DibbyHello
        active={hello}
        onDone={() => {
          router.push("/new");
          // Let the form mount under him before the overlay goes, so there's no gap.
          setTimeout(() => {
            setHello(false);
            buttons.value = 1;
          }, 80);
        }}
      />
    </View>
  );
}

type Load = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ok"; upcoming: MyPlan[]; sortOut: MyPlan[]; past: MyPlan[] };

function MyPlans({ signedIn }: { signedIn: boolean }) {
  // Crew filter (ARV-97): All, or one crew's plans. Only the crews your plans are in.
  const [picked, setCrewFilter] = useState<string | null>(null);
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const { setGuestPass } = useSession();
  // With an account the tab bar sits under the pinned button and looks after the bottom edge.
  const tabBar = useTabBar();
  const fetchPlans = useCallback(async () => {
    try {
      const { upcoming, sort_out, past, claimed } = await getMyPlans();
      setLoad({ kind: "ok", upcoming, sortOut: sort_out ?? [], past });
      // Signed in with a guest pass still here: its plans are on the account now, so drop it.
      if (signedIn && claimed !== undefined) await setGuestPass(null);
    } catch (e) {
      setLoad((prev) => (prev.kind === "ok" ? prev : { kind: "error", message: (e as Error).message }));
    }
  }, [signedIn, setGuestPass]);

  // Fresh every time you come back to it (after opening a plan, say).
  useFocusEffect(
    useCallback(() => {
      fetchPlans();
    }, [fetchPlans])
  );

  const allRows = load.kind === "ok" ? [...load.upcoming, ...load.sortOut, ...load.past] : [];
  const crewsIn = [...new Map(allRows.flatMap((p) => (p.crew ? [[p.crew.id, p.crew] as const] : []))).values()];
  // A crew that's no longer in your plans (left, deleted) falls back to All.
  const crewFilter = picked && crewsIn.some((c) => c.id === picked) ? picked : null;
  const shown = (rows: MyPlan[]) => (crewFilter ? rows.filter((p) => p.crew?.id === crewFilter) : rows).map(withLocal);

  // Quick actions from the list (swipe, or long-press for the sheet). "Can't go" shows straight
  // away but only goes to the server once the Undo bar's gone (5s), so Undo puts nothing back and
  // your spot and vote stay put till then. Leaving the screen sends it.
  const [out, setOut] = useState<Set<string>>(new Set());
  const [off, setOff] = useState<Set<string>>(new Set());
  const [undo, setUndo] = useState<{ slug: string; title: string } | null>(null);
  const [rain, setRain] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const [peek, setPeek] = useState<MyPlan | null>(null);
  const pending = useRef<{ slug: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  function withLocal(p: MyPlan): MyPlan {
    if (off.has(p.slug)) return { ...p, status: "cancelled" };
    if (out.has(p.slug)) return { ...p, rsvp: "out" };
    return p;
  }
  const drop = (set: Set<string>, slug: string) => {
    const next = new Set(set);
    next.delete(slug);
    return next;
  };

  const commit = useCallback(async () => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    setUndo(null);
    try {
      await setRsvp(p.slug, "out");
      await fetchPlans();
    } catch (e) {
      toast.error("Couldn't change that", { description: (e as Error).message });
    }
    setOut((s) => drop(s, p.slug));
  }, [fetchPlans]);

  // Off the screen (opening a plan, say): send what's waiting.
  useFocusEffect(
    useCallback(() => () => void commit(), [commit])
  );

  const cantGo = (p: MyPlan) => {
    setPeek(null);
    if (pending.current) void commit();
    setOut((s) => new Set(s).add(p.slug));
    pending.current = { slug: p.slug, timer: setTimeout(() => void commit(), 5000) };
    setUndo({ slug: p.slug, title: p.title });
  };
  const undoIt = () => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    setUndo(null);
    setOut((s) => drop(s, p.slug));
    Haptics.selectionAsync().catch(() => {});
  };

  const callOff = (p: MyPlan) => {
    setPeek(null);
    Alert.alert(`Call off ${p.title}?`, "Everyone sees it's not happening, and nobody owes anything for it. The plan stays up so no one's left wondering.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Call it off",
        style: "destructive",
        onPress: async () => {
          try {
            await editPlan(p.slug, { field: "cancel" });
            setOff((s) => new Set(s).add(p.slug));
            setRain((n) => n + 1);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
            // Let the card sit there called off for a beat before it moves down to Been and done.
            setTimeout(async () => {
              await fetchPlans();
              setOff((s) => drop(s, p.slug));
            }, 1800);
          } catch (e) {
            toast.error("Couldn't call it off", { description: (e as Error).message });
          }
        },
      },
    ]);
  };

  const live = (p: MyPlan) => (p.status === "voting" || p.status === "locked") && (!p.starts_at || Date.parse(p.starts_at) > Date.now());
  const quick = {
    cantGo: (p: MyPlan) => (!p.host && live(p) && p.rsvp !== "out" ? cantGo : null),
    callOff: (p: MyPlan) => (p.host && live(p) ? callOff : null),
    peek: (p: MyPlan) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      setPeek(p);
    },
    swiping: setSwiping,
  };
  const head = load.kind === "ok" ? homeHeadline(shown(load.upcoming), shown(load.sortOut)) : null;

  return (
    <SafeAreaView className="flex-1" edges={tabBar ? ["top"] : ["top", "bottom"]}>
      {/* Our own top bar, not the native header: on iOS 26 the header puts a grey glass bubble
          behind anything in it, which isn't the design (TestFlight, Nov 2026). */}
      <Stack.Screen options={{ headerShown: false }} />
      {/* The web's top bar: logo, and your initials (or ⋯) for the menu. */}
      <AppBar top={false} />
      <ScrollView
        scrollEnabled={!swiping}
        contentContainerClassName="gap-4 p-4"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await fetchPlans();
              setRefreshing(false);
            }}
          />
        }
      >
        {head && load.kind === "ok" && load.upcoming.length + load.sortOut.length + load.past.length > 0 ? <Headline {...head} /> : null}
        {!signedIn && load.kind === "ok" && load.upcoming.length + load.sortOut.length + load.past.length > 0 ? (
          <Pressable accessibilityRole="button" onPress={() => router.push("/sign-in")} className="flex-row gap-3 rounded-lg bg-information-lighter p-4 active:opacity-80">
            <Icon name="smartphone-line" className="text-[20px] leading-[24px] text-information-base" />
            <View className="flex-1 gap-0.5">
              <Text className="text-label-md text-information-base">Only on this phone for now</Text>
              <Text className="text-paragraph-sm text-text-strong-950">Add your email to see these plans on your other devices.</Text>
            </View>
          </Pressable>
        ) : null}
        {signedIn ? <InboxRow /> : null}
        {signedIn ? <CrewsStrip /> : null}
        {load.kind === "ok" && crewsIn.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" accessibilityLabel="Show plans from">
            <Choice label="All" selected={crewFilter === null} onPress={() => setCrewFilter(null)} />
            {crewsIn.map((c) => (
              <Choice key={c.id} label={`${c.emoji} ${c.name}`} selected={crewFilter === c.id} onPress={() => setCrewFilter(c.id)} />
            ))}
          </ScrollView>
        ) : null}
        {load.kind === "ok" && load.upcoming.length > 0 ? <PushAsk /> : null}
        {load.kind === "loading" ? (
          <>
            <PlanCardSkeleton />
            <PlanCardSkeleton />
          </>
        ) : load.kind === "error" ? (
          <Text className="text-paragraph-md text-text-sub-600">{load.message}</Text>
        ) : load.upcoming.length === 0 && load.sortOut.length === 0 && load.past.length === 0 ? (
          <View className="gap-2 py-8">
            <Text accessibilityRole="header" className="text-title-h3 text-text-strong-950">
              Nothing on. Suss.
            </Text>
            <Text className="text-paragraph-md text-text-sub-600">Start something and drop it in the group chat.</Text>
          </View>
        ) : (
          <>
            {shown(load.upcoming).length > 0 ? <Section title="Up next" plans={shown(load.upcoming)} quick={quick} /> : null}
            {shown(load.sortOut).length > 0 ? <Section title="To sort out" plans={shown(load.sortOut)} quick={quick} /> : null}
            {shown(load.past).length > 0 ? <Section title="Been and done" plans={shown(load.past)} quiet quick={quick} /> : null}
            {crewFilter && shown(load.upcoming).length + shown(load.sortOut).length + shown(load.past).length === 0 ? (
              <Text className="text-paragraph-md text-text-sub-600">Nothing from this crew yet.</Text>
            ) : null}
          </>
        )}
      </ScrollView>
      {undo ? <UndoBar key={undo.slug} text={`Can't go to ${undo.title}`} onUndo={undoIt} /> : null}
      {/* Just the one button: plan links open straight in the app, so no "Got a plan link?" here. */}
      <View className="p-4">
        <Button.Root variant="dibs" size="large" block onPress={() => router.push("/new")}>
          <Button.Icon name="add-line" />
          Start a plan
        </Button.Root>
      </View>
      <PlanPeek
        plan={peek}
        onClose={() => setPeek(null)}
        onOpen={(p) => {
          setPeek(null);
          router.push(`/p/${p.slug}`);
        }}
        onCantGo={peek ? quick.cantGo(peek) : null}
        onCallOff={peek ? quick.callOff(peek) : null}
      />
      {rain ? <EmojiRain key={rain} onDone={() => setRain(0)} /> : null}
    </SafeAreaView>
  );
}

const STAT_COLOUR = { week: "primary", shaping: "faded", votes: "primary", sortOut: "warning" } as const;

/**
 * The big line at the top: what's next, in words ("Next hang's Fri arvo."), with the when in violet,
 * and the week's counts as pills under it. Rewrites itself (with a little drop-in) when something changes.
 */
function Headline({ title, lead, when, stats, note, sub }: HomeHeadline) {
  return (
    <View className="gap-3 pb-1 pt-2" accessible accessibilityRole="header" accessibilityLabel={sub ? `${title} ${sub}` : title} accessibilityLiveRegion="polite">
      <Reanimated.Text key={title} entering={FadeInDown.duration(260)} className="font-display text-[34px] leading-[38px] text-text-strong-950">
        {lead}
        {when ? <Text className="text-primary-base">{when}</Text> : null}
        {when ? "." : null}
      </Reanimated.Text>
      {stats.length ? (
        <Reanimated.View key={sub} entering={FadeIn.duration(260)} className="flex-row flex-wrap gap-2">
          {stats.map((s) => (
            <Badge.Root key={s.key} size="medium" variant="lighter" color={STAT_COLOUR[s.key]}>
              <Badge.Icon name={s.icon} />
              {s.label}
            </Badge.Root>
          ))}
        </Reanimated.View>
      ) : note ? (
        <Reanimated.Text key={note} entering={FadeIn.duration(260)} className="text-paragraph-md text-text-sub-600">
          {note}
        </Reanimated.Text>
      ) : null}
    </View>
  );
}

type Quick = {
  cantGo: (p: MyPlan) => ((p: MyPlan) => void) | null;
  callOff: (p: MyPlan) => ((p: MyPlan) => void) | null;
  peek: (p: MyPlan) => void;
  swiping: (on: boolean) => void;
};

/** "Up next" leads the screen (title-h3); later sections are small eyebrows, like the web's /home. */
function Section({ title, plans, lead, quiet, quick }: { title: string; plans: MyPlan[]; lead?: boolean; quiet?: boolean; quick: Quick }) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className={lead ? "text-title-h3 text-text-strong-950" : "pt-2 text-subheading-sm uppercase text-text-soft-400"}>
        {title}
      </Text>
      {plans.map((p) => {
        const cantGo = quick.cantGo(p);
        const callOff = quick.callOff(p);
        return (
        <SwipeRow
          key={p.slug}
          onSwiping={quick.swiping}
          right={cantGo ? { label: "Can't go", icon: "close-circle-line", tone: "ink", onAction: () => cantGo(p) } : null}
          left={callOff ? { label: "Call off", icon: "forbid-line", tone: "error", onAction: () => callOff(p) } : null}
        >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={p.title}
          accessibilityHint="Hold for a quick look"
          disabled={p.status === "cancelled"}
          onPress={() => router.push(`/p/${p.slug}`)}
          onLongPress={() => quick.peek(p)}
          delayLongPress={350}
        >
          <PlanCard
            struck={p.rsvp === "out" && p.status !== "cancelled" ? "Can't make it" : null}
            plain
            quiet={quiet}
            title={p.title}
            status={p.status}
            statusLabel={p.status_label}
            meta={p.role_label ?? (p.host ? "Hosting" : "Going")}
            byline={p.crew ? `${p.crew.emoji} ${p.crew.name}` : null}
            facts={facts(p)}
            footer={
              <View className="w-full gap-3">
                <View className="flex-row items-center justify-between">
                  {p.faces && p.faces.length ? (
                    <AvatarGroup.Root size="32">
                      {p.faces.slice(0, 5).map((f, i) => (
                        <Avatar.Root key={`${f.name}-${i}`} color={f.colour} name={f.name} />
                      ))}
                      {p.faces.length > 5 ? <AvatarGroup.Overflow>{`+${p.faces.length - 5}`}</AvatarGroup.Overflow> : null}
                    </AvatarGroup.Root>
                  ) : (
                    <View />
                  )}
                  <Text className="text-paragraph-sm text-text-sub-600">{p.going} in</Text>
                </View>
                {nudgeFor(p) ? (
                  <View className="flex-row items-center gap-2 border-t border-stroke-soft-200 pt-3">
                    <Icon name="arrow-right-line" className="text-[16px] leading-[16px] text-primary-dark" />
                    <Text className="flex-1 text-label-sm text-primary-dark">{nudgeFor(p)}</Text>
                  </View>
                ) : null}
              </View>
            }
          />
        </Pressable>
        </SwipeRow>
        );
      })}
    </View>
  );
}

/** The web's row facts: the day and time (only once there is one), then the place or the area. */
function facts(p: MyPlan): PlanFact[] {
  const out: PlanFact[] = [];
  const when = whenLong(p.starts_at);
  if (when) out.push({ icon: "calendar-line", text: when });
  const where = p.place ?? p.area;
  if (where) out.push({ icon: "map-pin-line", text: where });
  return out;
}

/** The server's nudge (money, wrap-up), or the one the app can work out on an older server. */
function nudgeFor(p: MyPlan): string | null {
  if (p.nudge !== undefined) return p.nudge;
  if (!p.host && !p.rsvp && p.status !== "cancelled" && p.status !== "wrapped") return "You haven't said if you're in";
  return null;
}
