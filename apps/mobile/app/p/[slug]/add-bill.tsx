import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import type { BillsDetail } from "@dibs/shared/bills-api";
import { formatAud, ROULETTE_CAP_CENTS, rouletteAllowed } from "@dibs/shared/bills";
import { AI_CONSENT_PLAN, hasAiConsent } from "@/components/dibby/ai-consent";
import { Monogram } from "@/components/dibby/monogram";
import { emptyPay, PayField, type PayValue } from "@/components/dibby/pay-field";
import { CurrencyChips, phoneCurrency } from "@/components/dibby/currency-chips";
import { currencySymbol } from "@dibs/shared/currencies";
import { METHOD } from "@dibs/shared/pay-methods";
import { TopBar } from "@/components/dibby/top-bar";
import * as Button from "@/components/ui/button";
import * as Checkbox from "@/components/ui/checkbox";
import * as Input from "@/components/ui/input";
import * as Label from "@/components/ui/label";
import * as SegmentedControl from "@/components/ui/segmented-control";
import { toast } from "@/components/ui/toast";
import { billsAction, getBills, pickReceipt, takeReceipt, uploadReceipt } from "@/lib/bills";
import { cn } from "@/utils/cn";

const MODES = [
  { id: "even", label: "Even", name: "Split evenly" },
  { id: "exclude", label: "Not all", name: "Split evenly, not everyone" },
  { id: "amount", label: "$", name: "Dollar amounts" },
  { id: "percent", label: "%", name: "Percentages" },
  { id: "roulette", label: "Spin", name: "Spin the wheel" },
] as const;
type Mode = (typeof MODES)[number]["id"];

const toCents = (raw: string) => {
  const n = Number(raw.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};
const num = (raw: string | undefined) => {
  const n = Number(String(raw ?? "").replace(/[$,%\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * "I paid for something": the web's Add a bill (bills?add=1), with the same five ways to split, or
 * a receipt split by item (ARV-33). People who came only. Dibby never holds or moves money.
 */
export default function AddBill() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [detail, setDetail] = useState<BillsDetail | null>(null);
  const [kind, setKind] = useState<"bill" | "receipt">("bill");
  useFocusEffect(
    useCallback(() => {
      getBills(slug)
        .then(setDetail)
        .catch((e) => toast.error((e as Error).message));
    }, [slug])
  );

  if (!detail)
    return (
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <TopBar title="Add a bill" />
        <ActivityIndicator className="mt-8" />
      </SafeAreaView>
    );
  if (!detail.me?.attended)
    return (
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <TopBar title="Add a bill" />
        <Text className="p-4 text-paragraph-md text-text-sub-600">Only people who came can add bills.</Text>
      </SafeAreaView>
    );

  return (
    <SafeAreaView className="flex-1" edges={["bottom"]}>
      <TopBar title={kind === "receipt" ? "Scan a receipt" : "Add a bill"} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1">
        <View className="px-4 pt-4">
          <SegmentedControl.Root value={kind} onValueChange={(v) => setKind(v as "bill" | "receipt")}>
            <SegmentedControl.List accessibilityLabel="How to add it">
              <SegmentedControl.Trigger value="bill">Type the total</SegmentedControl.Trigger>
              <SegmentedControl.Trigger value="receipt">Split by item</SegmentedControl.Trigger>
            </SegmentedControl.List>
          </SegmentedControl.Root>
        </View>
        {kind === "receipt" ? <ReceiptForm slug={slug} needsPayid={detail.me.needs_payid} detail={detail} /> : <BillForm slug={slug} detail={detail} />}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function BillForm({ slug, detail }: { slug: string; detail: BillsDetail }) {
  const people = detail.came;
  const [title, setTitle] = useState("");
  const [total, setTotal] = useState("");
  const [mode, setMode] = useState<Mode>("even");
  const [on, setOn] = useState<Set<string>>(new Set(people.map((p) => p.id)));
  const [parts, setParts] = useState<Record<string, string>>({});
  const [pay, setPay] = useState<PayValue>(emptyPay);
  // One currency per plan: the first bill picks it (the phone's own to start).
  const [cur, setCur] = useState<string>(detail.currency_locked && detail.currency ? detail.currency : phoneCurrency());
  const money = (c: number) => formatAud(c, cur);
  const [busy, setBusy] = useState(false);
  const cents = toCents(total);
  const custom = mode === "amount" || mode === "percent";
  const partsSum = people.reduce((n, p) => n + num(parts[p.id]), 0);
  const count = mode === "exclude" ? on.size : people.length;
  const each = count ? Math.floor(cents / count) : 0;

  // The wheel has a cap: a big bill goes back to an even split.
  useEffect(() => {
    if (mode === "roulette" && cents > 0 && !rouletteAllowed(cents)) setMode("even");
  }, [cents, mode]);

  async function save() {
    if (!cents) return toast.error("Pop in the total, like 186.00.");
    if (detail.me?.needs_payid && !pay.value.trim()) return toast.error(`Add your ${METHOD[pay.method].label} so people can pay you back.`);
    setBusy(true);
    try {
      await billsAction(slug, {
        action: "add",
        title: title.trim() || "Bill",
        total,
        mode,
        on: [...on],
        parts: custom ? parts : undefined,
        payid: pay.value.trim() || undefined,
        pay_method: pay.value.trim() ? pay.method : undefined,
        currency: cur,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success(mode === "roulette" ? "Added. Everyone opts in, then you spin." : "Added. Everyone can see what they owe.");
      router.back();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ScrollView contentContainerClassName="gap-5 p-4 pb-8" keyboardShouldPersistTaps="handled">
        <Field label="What for">
          <Input.Root size="large">
            <Input.Wrapper>
              <Input.Input value={title} onChangeText={setTitle} placeholder="Dinner" maxLength={80} />
            </Input.Wrapper>
          </Input.Root>
        </Field>
        <Field label="Total">
          <Input.Root size="large">
            <Input.Wrapper>
              <Text className="text-number-md text-text-sub-600">{currencySymbol(cur)}</Text>
              <Input.Input value={total} onChangeText={setTotal} placeholder="186.00" keyboardType="decimal-pad" accessibilityLabel={`Total in ${cur}`} />
            </Input.Wrapper>
          </Input.Root>
          {detail.currency_locked ? null : <CurrencyChips value={cur} onChange={setCur} />}
        </Field>
        <Field label="Split">
          <SegmentedControl.Root value={mode} onValueChange={(v) => setMode(v as Mode)}>
            <SegmentedControl.List accessibilityLabel="How to split it">
              {MODES.filter((m) => detail.spin !== false || m.id !== "roulette").map((m) => (
                <SegmentedControl.Trigger key={m.id} value={m.id} disabled={m.id === "roulette" && cents > ROULETTE_CAP_CENTS} accessibilityLabel={m.name}>
                  {m.label}
                </SegmentedControl.Trigger>
              ))}
            </SegmentedControl.List>
          </SegmentedControl.Root>
          <Text className="text-paragraph-sm text-text-sub-600">
            {mode === "even"
              ? cents
                ? `${money(each)} each, ${people.length} ways.`
                : `Even between the ${people.length} who came.`
              : mode === "exclude"
                ? `Untick anyone who wasn't in on it.${cents && on.size ? ` ${money(each)} each.` : ""}`
                : mode === "amount"
                  ? `${money(Math.round(partsSum * 100))} of ${cents ? money(cents) : "the total"} so far.`
                  : mode === "percent"
                    ? `${partsSum}% of 100% so far.`
                    : `Everyone who opts in goes on the wheel. Whoever it lands on pays the lot. Up to ${money(ROULETTE_CAP_CENTS)}.`}
          </Text>
        </Field>

        {mode === "exclude" || custom ? (
          <View className="rounded-lg border border-stroke-soft-200 bg-bg-white-0 px-4">
            {people.map((p, i) => {
              const ticked = on.has(p.id);
              return (
                <View key={p.id} className={cn("min-h-14 flex-row items-center gap-3 py-2", i && "border-t border-stroke-soft-200")}>
                  <Monogram name={p.name} colour={p.colour} size={32} />
                  <Text className="flex-1 text-label-md text-text-strong-950">{p.id === detail.me?.id ? "You" : p.name}</Text>
                  {mode === "exclude" ? (
                    <Checkbox.Root
                      checked={ticked}
                      onCheckedChange={() => {
                        const next = new Set(on);
                        if (ticked) next.delete(p.id);
                        else next.add(p.id);
                        setOn(next);
                      }}
                      accessibilityLabel={`${p.name} is on this bill`}
                    />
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
        ) : null}

        {detail.me?.needs_payid ? <PayField pay={pay} setPay={setPay} /> : null}
      </ScrollView>
      <View className="border-t border-stroke-soft-200 bg-bg-white-0 p-4">
        <Button.Root size="large" block disabled={busy || !cents} onPress={save}>
          {busy ? "Adding…" : mode === "roulette" ? "Add it and get spinning" : "Add bill"}
        </Button.Root>
      </View>
    </>
  );
}

/** A receipt split by item (ARV-33): the photo, what it was for, and whether Dibby may read it. */
function ReceiptForm({ slug, needsPayid, detail }: { slug: string; needsPayid: boolean; detail: BillsDetail }) {
  const [photo, setPhoto] = useState<{ uri: string } | null>(null);
  const [title, setTitle] = useState("");
  const [pay, setPay] = useState<PayValue>(emptyPay);
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);
  // Ticked only if they've already said OK to Dibby's AI on this phone.
  useEffect(() => {
    hasAiConsent().then(setAi);
  }, []);

  async function camera() {
    const shot = await takeReceipt();
    if (shot === "denied") return toast.info("Camera's off for the app", { description: "Turn it on in Settings, or pick a photo instead." });
    if (shot) setPhoto(shot);
  }

  async function send() {
    if (!photo) return toast.error("Take a photo of the receipt first.");
    if (needsPayid && !pay.value.trim()) return toast.error(`Add your ${METHOD[pay.method].label} so people can pay you back.`);
    setBusy(true);
    try {
      const res = await uploadReceipt(slug, photo, { title: title.trim(), payid: pay.value.trim() || undefined, payMethod: pay.method, currency: detail.currency_locked && detail.currency ? detail.currency : phoneCurrency(), ai });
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

  return (
    <>
      <ScrollView contentContainerClassName="gap-5 p-4 pb-8" keyboardShouldPersistTaps="handled">
        <Text className="text-paragraph-md text-text-sub-600">Dibby reads the items off the receipt, everyone taps what they had, and it&rsquo;s split by item.</Text>
        <Field label="What for">
          <Input.Root size="large">
            <Input.Wrapper>
              <Input.Input value={title} onChangeText={setTitle} placeholder="Dinner" maxLength={80} />
            </Input.Wrapper>
          </Input.Root>
        </Field>
        <Field label="The receipt">
          {photo ? (
            <View className="gap-2">
              <View className="h-56 overflow-hidden rounded-lg border border-stroke-soft-200 bg-bg-weak-50">
                <Image source={{ uri: photo.uri }} contentFit="contain" style={{ width: "100%", height: "100%" }} accessibilityIgnoresInvertColors />
              </View>
              <View className="flex-row gap-2">
                <Button.Root size="small" variant="neutral" mode="stroke" className="flex-1" onPress={camera}>
                  <Button.Icon name="camera-line" />
                  Retake
                </Button.Root>
                <Button.Root size="small" variant="neutral" mode="ghost" className="flex-1" onPress={async () => setPhoto((await pickReceipt()) ?? photo)}>
                  <Button.Icon name="image-line" />
                  Pick another
                </Button.Root>
              </View>
            </View>
          ) : (
            <View className="gap-2">
              <Button.Root variant="neutral" mode="stroke" block onPress={camera}>
                <Button.Icon name="camera-line" />
                Take a photo of the receipt
              </Button.Root>
              <Button.Root variant="neutral" mode="ghost" block onPress={async () => setPhoto(await pickReceipt())}>
                <Button.Icon name="image-line" />
                Or pick one from your photos
              </Button.Root>
            </View>
          )}
          <Text className="text-paragraph-sm text-text-sub-600">Flat, in good light, the whole thing in frame. Only people on the bill can see it.</Text>
        </Field>
        {needsPayid ? <PayField pay={pay} setPay={setPay} /> : null}
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ai }} onPress={() => setAi(!ai)} className="flex-row items-start gap-3">
          <Checkbox.Root checked={ai} onCheckedChange={() => setAi(!ai)} accessibilityLabel="Let Dibby read the items" />
          <View className="flex-1 gap-1">
            <Text className="text-label-sm text-text-strong-950">Let Dibby read the items off it</Text>
            <Text className="text-paragraph-xs text-text-sub-600">
              {AI_CONSENT_PLAN.split(".")[0]}. The photo goes to Anthropic, and nothing else about the plan does. Anthropic doesn&rsquo;t train its models on it.
            </Text>
          </View>
        </Pressable>
      </ScrollView>
      <View className="border-t border-stroke-soft-200 bg-bg-white-0 p-4">
        <Button.Root size="large" block disabled={busy || !photo} onPress={send}>
          {busy ? (ai ? "Reading it…" : "Saving…") : "Next: who had what"}
        </Button.Root>
      </View>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View className="gap-2">
      <Label.Root>{label}</Label.Root>
      {children}
    </View>
  );
}
