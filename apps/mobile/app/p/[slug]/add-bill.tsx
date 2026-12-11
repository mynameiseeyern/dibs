import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Easing, FadeInLeft, FadeInRight } from "react-native-reanimated";
import type { BillsDetail } from "@dibs/shared/bills-api";
import { formatAud, ROULETTE_CAP_CENTS, rouletteAllowed } from "@dibs/shared/bills";
import { currencySymbol } from "@dibs/shared/currencies";
import { isPayMethod, METHOD } from "@dibs/shared/pay-methods";
import { AI_CONSENT_PLAN, hasAiConsent } from "@/components/dibby/ai-consent";
import { CurrencyChips, phoneCurrency } from "@/components/dibby/currency-chips";
import { DibbyHero, StepBar } from "@/components/dibby/hero";
import { Option, usePace, type Pose } from "@/components/dibby/flow";
import { KeyboardRoot, KeyboardSpacer } from "@/components/dibby/keyboard-spacer";
import { Monogram } from "@/components/dibby/monogram";
import { emptyPay, PayField, type PayValue } from "@/components/dibby/pay-field";
import { TopBar } from "@/components/dibby/top-bar";
import * as Button from "@/components/ui/button";
import * as Checkbox from "@/components/ui/checkbox";
import { Icon, type IconName } from "@/components/ui/icon";
import * as Input from "@/components/ui/input";
import { Placeholder } from "@/components/ui/placeholder";
import { toast } from "@/components/ui/toast";
import { billsAction, getBills, pickReceipt, takeReceipt, uploadReceipt } from "@/lib/bills";
import { useSession } from "@/lib/session";
import { useColour } from "@/lib/theme";
import { cn } from "@/utils/cn";

type Mode = "even" | "exclude" | "amount" | "percent" | "roulette";
type Step = "total" | "split" | "who" | "receipt" | "pay";

const toCents = (raw: string) => {
  const n = Number(raw.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};
const num = (raw: string | undefined) => {
  const n = Number(String(raw ?? "").replace(/[$,%\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const POSE: Record<Step, Pose> = { total: "phone", split: "think", who: "look", receipt: "point", pay: "hi" };

/**
 * "I paid for something", full screen and one thing at a time, like making a plan (the web's
 * BillFlow): the total, or a photo of the receipt; how to split it; who's in on it when that
 * matters; then where to pay you back, filled in from last time. People who came only. The app
 * never holds or moves money.
 */
export default function AddBill() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [detail, setDetail] = useState<BillsDetail | null>(null);
  useFocusEffect(
    useCallback(() => {
      getBills(slug)
        .then(setDetail)
        .catch((e) => toast.error((e as Error).message));
    }, [slug])
  );

  if (!detail || !detail.me?.attended)
    return (
      <View className="flex-1 bg-bg-white-0">
        <TopBar title="Add a bill" />
        {detail ? <Text className="p-4 text-paragraph-md text-text-sub-600">Only people who came can add bills.</Text> : <ActivityIndicator className="mt-8" />}
      </View>
    );

  return (
    <KeyboardRoot>
      <BillFlow slug={slug} detail={detail} />
    </KeyboardRoot>
  );
}

function BillFlow({ slug, detail }: { slug: string; detail: BillsDetail }) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 16);
  const pace = usePace();
  const caret = useColour("primary-base");
  const { state, setMe } = useSession();
  const people = detail.came;
  const meId = detail.me!.id;

  const [path, setPath] = useState<"total" | "receipt">("total");
  const [step, setStep] = useState<Step>("total");
  const [dir, setDir] = useState<1 | -1>(1);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState("");
  const [total, setTotal] = useState("");
  // One currency per plan: the first bill picks it (the phone's own to start).
  const [cur, setCur] = useState<string>(detail.currency_locked && detail.currency ? detail.currency : phoneCurrency());
  const [mode, setMode] = useState<Mode>("even");
  const [on, setOn] = useState<Set<string>>(new Set(people.map((p) => p.id)));
  const [parts, setParts] = useState<Record<string, string>>({});

  const [photo, setPhoto] = useState<{ uri: string } | null>(null);
  const [ai, setAi] = useState(false);
  useEffect(() => {
    hasAiConsent().then(setAi);
  }, []);

  // Their saved details (on their account): filled in, with Change.
  const saved = detail.me?.pay && isPayMethod(detail.me.pay.method) ? { method: detail.me.pay.method, value: detail.me.pay.value } : null;
  const [pay, setPay] = useState<PayValue>(saved ?? emptyPay());
  const [editing, setEditing] = useState(!saved);

  const cents = toCents(total);
  const money = (c: number) => formatAud(c, cur);
  const partsSum = people.reduce((n, p) => n + num(parts[p.id]), 0);
  const count = mode === "exclude" ? on.size : people.length;
  const each = count ? Math.floor(cents / count) : 0;
  const spin = detail.spin !== false;

  // The wheel has a cap: a total over it goes back to an even split.
  useEffect(() => {
    if (mode === "roulette" && cents > 0 && !rouletteAllowed(cents)) setMode("even");
  }, [cents, mode]);

  const needsWho = mode === "exclude" || mode === "amount" || mode === "percent";
  const order: Step[] = path === "receipt" ? ["total", "receipt", "pay"] : ["total", "split", ...(needsWho ? (["who"] as const) : []), "pay"];
  const at = order.indexOf(step);
  const isLast = step === "pay";

  const question: Record<Step, string> = {
    total: "How much was it?",
    split: "How are we splitting it?",
    who: mode === "exclude" ? "Who's in on it?" : mode === "amount" ? "Who owes what?" : "Who's paying what share?",
    receipt: "Got the receipt?",
    pay: saved && !editing ? "Same place as last time?" : "Where do they pay you?",
  };

  const ready =
    step === "total"
      ? cents > 0
      : step === "who"
        ? mode === "exclude"
          ? on.size > 0
          : mode === "amount"
            ? Math.round(partsSum * 100) === cents
            : Math.round(partsSum * 100) === 10000
        : step === "receipt"
          ? Boolean(photo)
          : step === "pay"
            ? Boolean(pay.value.trim())
            : true;

  function go(next: Step, d: 1 | -1) {
    Haptics.selectionAsync();
    setDir(d);
    setStep(next);
  }
  function back() {
    if (at <= 0) return router.back();
    const prev = order[at - 1]!;
    if (prev === "total") setPath("total");
    go(prev, -1);
  }
  function next() {
    if (!ready || busy) return;
    if (!isLast) return go(order[at + 1]!, 1);
    return path === "receipt" ? sendReceipt() : save();
  }

  /** The new details are saved to their account with the bill; keep the session's copy in step. */
  function savedLocally() {
    if (state.status === "signedIn" && state.me) setMe({ ...state.me, pay: { method: pay.method, value: pay.value.trim() } });
  }

  async function snap(from: "camera" | "photos") {
    const shot = from === "camera" ? await takeReceipt() : await pickReceipt();
    if (shot === "denied") return toast.info("Camera's off for the app", { description: "Turn it on in Settings, or pick a photo instead." });
    if (!shot) return;
    setPhoto(shot);
    if (step === "total") {
      setPath("receipt");
      go("receipt", 1);
    }
  }

  async function save() {
    setBusy(true);
    try {
      await billsAction(slug, {
        action: "add",
        title: title.trim() || "Bill",
        total,
        mode,
        on: [...on],
        parts: mode === "amount" || mode === "percent" ? parts : undefined,
        payid: pay.value.trim(),
        pay_method: pay.method,
        currency: cur,
      });
      savedLocally();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success(mode === "roulette" ? "Added. Everyone opts in, then you spin." : "Added. Everyone can see what they owe.");
      router.back();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function sendReceipt() {
    if (!photo) return;
    setBusy(true);
    try {
      const res = await uploadReceipt(slug, photo, { title: title.trim(), payid: pay.value.trim(), payMethod: pay.method, currency: cur, ai });
      savedLocally();
      if (ai && !res.read) toast.info("Dibby couldn't read that one", { description: "Type the items in. It only takes a sec." });
      else if (res.read) toast.success("Read it", { description: "Check the items, then everyone taps what they had." });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const label = busy
    ? path === "receipt" && ai
      ? "Reading it…"
      : "Saving…"
    : !isLast
      ? "Continue"
      : path === "receipt"
        ? "Next: who had what"
        : mode === "roulette"
          ? "Add it and get spinning"
          : "Add the bill";

  const choices: { id: Mode; icon: IconName; name: string; line: string; off?: string }[] = [
    { id: "even", icon: "pie-chart-2-line", name: "Evenly", line: cents ? `${money(Math.floor(cents / Math.max(people.length, 1)))} each, ${people.length} ways` : `Between the ${people.length} who came` },
    { id: "exclude", icon: "user-unfollow-line", name: "Evenly, not everyone", line: "Untick anyone who wasn’t in on it" },
    { id: "amount", icon: "money-dollar-circle-line", name: "Set amounts", line: "Type what each person owes" },
    { id: "percent", icon: "percent-line", name: "Percentages", line: "Everyone’s share out of 100%" },
    ...(spin
      ? [{ id: "roulette" as const, icon: "donut-chart-line" as const, name: "Spin the wheel", line: "Whoever it lands on pays the lot", off: cents > ROULETTE_CAP_CENTS ? `The wheel’s for bills up to ${money(ROULETTE_CAP_CENTS)}` : undefined }]
      : []),
  ];

  const enter = pace.reduce ? undefined : (dir === 1 ? FadeInRight : FadeInLeft).duration(260).easing(Easing.out(Easing.cubic));

  return (
    <View className="flex-1 bg-bg-white-0" style={{ paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View className="mt-2 h-12 flex-row items-center gap-3 px-2">
        <Button.Root variant="neutral" mode="ghost" iconOnly accessibilityLabel={step === "total" ? "Close" : "Back"} onPress={back} disabled={busy}>
          <Button.Icon name={step === "total" ? "close-line" : "arrow-left-line"} />
        </Button.Root>
        <StepBar count={order.length} at={at} />
        <View className="w-10" />
      </View>
      <View className="px-4 pt-2">
        <DibbyHero pose={POSE[step]} question={question[step]} size={96} />
      </View>

      <ScrollView className="flex-1" contentContainerClassName="px-4 pb-6 pt-6" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <Animated.View key={step} entering={enter} className="gap-6">
          {step === "total" ? (
            <>
              <View className="flex-row items-baseline justify-center gap-1">
                <Text className="font-title text-[40px] leading-[48px] text-text-sub-600">{currencySymbol(cur)}</Text>
                <View className="relative min-w-[160px] max-w-[260px]">
                  <Placeholder show={!total} ink="faint" className="inset-x-0 top-0 py-2 text-center font-title text-[56px] leading-[64px]">
                    0.00
                  </Placeholder>
                  <TextInput
                    value={total}
                    onChangeText={(t) => setTotal(t.replace(/[^\d.,]/g, ""))}
                    placeholder="0.00"
                    placeholderTextColor="transparent"
                    keyboardType="decimal-pad"
                    autoFocus
                    selectionColor={caret}
                    accessibilityLabel={`Total in ${cur}`}
                    className="border-b-2 border-primary-base py-2 text-center font-title text-[56px] leading-[64px] text-text-strong-950"
                    style={{ fontVariant: ["tabular-nums"] }}
                  />
                </View>
              </View>
              {detail.currency_locked ? null : <CurrencyChips value={cur} onChange={setCur} />}
              <View className="gap-1">
                <Text className="text-label-sm text-text-sub-600">What for (optional)</Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="Dinner"
                  maxLength={80}
                  selectionColor={caret}
                  accessibilityLabel="What for"
                  className="border-b-2 border-primary-base py-2 font-title text-[26px] leading-[32px] text-text-strong-950"
                />
              </View>
              <View className="flex-row items-center gap-3">
                <View className="h-px flex-1 bg-stroke-soft-200" />
                <Text className="text-paragraph-sm text-text-soft-400">or</Text>
                <View className="h-px flex-1 bg-stroke-soft-200" />
              </View>
              <View className="gap-2">
                <Button.Root variant="neutral" mode="stroke" size="large" block onPress={() => snap("camera")}>
                  <Button.Icon name="camera-line" />
                  Snap the receipt, split by item
                </Button.Root>
                <Button.Root variant="neutral" mode="ghost" block onPress={() => snap("photos")}>
                  <Button.Icon name="image-line" />
                  Or pick one from your photos
                </Button.Root>
              </View>
            </>
          ) : null}

          {step === "receipt" ? (
            <>
              {photo ? (
                <View className="h-72 overflow-hidden rounded-lg border border-stroke-soft-200 bg-bg-weak-50">
                  <Image source={{ uri: photo.uri }} contentFit="contain" style={{ width: "100%", height: "100%" }} accessibilityLabel="Your receipt" />
                </View>
              ) : null}
              <View className="flex-row gap-2">
                <Button.Root size="small" variant="neutral" mode="stroke" className="flex-1" onPress={() => snap("camera")}>
                  <Button.Icon name="camera-line" />
                  Retake
                </Button.Root>
                <Button.Root size="small" variant="neutral" mode="ghost" className="flex-1" onPress={() => snap("photos")}>
                  <Button.Icon name="image-line" />
                  Pick another
                </Button.Root>
              </View>
              <Text className="text-center text-paragraph-md text-text-sub-600">Everyone taps what they had, and it&rsquo;s split by item. Only people on the bill can see the photo.</Text>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ai }} onPress={() => setAi(!ai)} className="flex-row items-start gap-3">
                <Checkbox.Root checked={ai} onCheckedChange={() => setAi(!ai)} accessibilityLabel="Let Dibby read the items" />
                <View className="flex-1 gap-1">
                  <Text className="text-label-sm text-text-strong-950">Let Dibby read the items off it</Text>
                  <Text className="text-paragraph-xs text-text-sub-600">
                    {AI_CONSENT_PLAN.split(".")[0]}. The photo goes to Anthropic, and nothing else about the plan does. Anthropic doesn&rsquo;t train its models on it.
                  </Text>
                </View>
              </Pressable>
            </>
          ) : null}

          {step === "split" ? (
            <View className="gap-3" accessibilityRole="radiogroup">
              {choices.map((c) => (
                <View key={c.id} className={c.off ? "opacity-50" : undefined} pointerEvents={c.off ? "none" : "auto"}>
                  <Option icon={c.icon} title={c.name} body={c.off ?? c.line} selected={mode === c.id} onPress={() => setMode(c.id)} />
                </View>
              ))}
              {mode === "even" && cents % Math.max(people.length, 1) !== 0 ? (
                <Text className="text-paragraph-sm text-text-sub-600">Doesn&rsquo;t split evenly, so one person picks up the extra cent or two.</Text>
              ) : null}
            </View>
          ) : null}

          {step === "who" ? (
            <>
              <View className="rounded-lg border border-stroke-soft-200 bg-bg-white-0 px-4">
                {people.map((p, i) => {
                  const ticked = on.has(p.id);
                  return (
                    <View key={p.id} className={cn("min-h-14 flex-row items-center gap-3 py-2", i && "border-t border-stroke-soft-200")}>
                      <Monogram name={p.name} colour={p.colour} size={32} />
                      <Text className="flex-1 text-label-md text-text-strong-950">{p.id === meId ? "You" : p.name}</Text>
                      {mode === "exclude" ? (
                        <>
                          <Text className="text-number-sm text-text-sub-600">{ticked ? money(each) : "—"}</Text>
                          <Checkbox.Root
                            checked={ticked}
                            onCheckedChange={() => {
                              const n = new Set(on);
                              if (ticked) n.delete(p.id);
                              else n.add(p.id);
                              setOn(n);
                            }}
                            accessibilityLabel={`${p.name} is on this bill`}
                          />
                        </>
                      ) : (
                        <View className="w-24">
                          <Input.Root size="small">
                            <Input.Wrapper>
                              <Input.Input
                                value={parts[p.id] ?? ""}
                                onChangeText={(v) => setParts({ ...parts, [p.id]: v })}
                                placeholder={mode === "amount" ? "0.00" : "0"}
                                keyboardType="decimal-pad"
                                accessibilityLabel={`${p.name}'s ${mode === "amount" ? "amount" : "percentage"}`}
                              />
                              <Text className="text-paragraph-sm text-text-sub-600">{mode === "percent" ? "%" : ""}</Text>
                            </Input.Wrapper>
                          </Input.Root>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
              <Text accessibilityLiveRegion="polite" className="text-paragraph-sm text-text-sub-600">
                {mode === "exclude"
                  ? `${on.size} of ${people.length} in on it.`
                  : mode === "amount"
                    ? `${money(Math.round(partsSum * 100))} of ${money(cents)}. Leave anyone who isn’t paying blank.`
                    : `${Number(partsSum.toFixed(2))}% of 100%. Any leftover cent goes to one person.`}
              </Text>
            </>
          ) : null}

          {step === "pay" ? (
            !editing ? (
              <>
                <View className="flex-row items-center gap-4 rounded-lg border-2 border-primary-base bg-primary-lighter p-4">
                  <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-base">
                    <Icon name={METHOD[pay.method].link ? "link" : "bank-line"} className="text-[24px] leading-[24px] text-static-white" />
                  </View>
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text className="text-paragraph-sm text-text-sub-600">{METHOD[pay.method].label}</Text>
                    <Text className="font-title text-[20px] leading-[26px] text-text-strong-950">{pay.value}</Text>
                  </View>
                  <Button.Root size="small" variant="neutral" mode="stroke" onPress={() => setEditing(true)}>
                    Change
                  </Button.Root>
                </View>
                <Text className="text-paragraph-sm text-text-sub-600">Only people on this bill see it, and the app never touches the money.</Text>
              </>
            ) : (
              <PayField
                pay={pay}
                setPay={setPay}
                hint={
                  state.status === "signedIn"
                    ? "Only people on this bill see it. Saved to your account for next time, and you can change it any time in You."
                    : "Only people on the bill see it. The app never touches the money."
                }
              />
            )
          ) : null}
        </Animated.View>
      </ScrollView>

      <View className="px-4 pt-3" style={{ paddingBottom: bottom }}>
        <Button.Root variant={isLast ? "dibs" : "primary"} size="large" block disabled={!ready || busy} onPress={next}>
          {label}
        </Button.Root>
      </View>
      <KeyboardSpacer less={bottom - 12} />
    </View>
  );
}
