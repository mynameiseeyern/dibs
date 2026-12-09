import { useCallback, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import type { BillsDetail } from "@dibs/shared/bills-api";
import { Monogram } from "@/components/dibby/monogram";
import { TopBar } from "@/components/dibby/top-bar";
import * as Button from "@/components/ui/button";
import * as Checkbox from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import * as Input from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { billsAction, getBills } from "@/lib/bills";

/**
 * Wrap-up, for hosts: the web's /p/[slug]/wrap. Tick who actually came (only they can be on bills
 * or see your PayID), add anyone who turned up last minute, then on to bills, or nothing to split.
 */
export default function Wrap() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [detail, setDetail] = useState<BillsDetail | null>(null);
  const [came, setCame] = useState<Set<string>>(new Set());
  const [walkIns, setWalkIns] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getBills(slug)
        .then((d) => {
          setDetail(d);
          setCame(new Set(d.wrap?.people.filter((p) => p.ticked).map((p) => p.id) ?? []));
        })
        .catch((e) => toast.error((e as Error).message));
    }, [slug])
  );

  if (!detail)
    return (
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <TopBar title="Wrap-up" />
        <ActivityIndicator className="mt-8" />
      </SafeAreaView>
    );
  const wrap = detail.wrap;
  if (!wrap)
    return (
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <TopBar title="Wrap-up" />
        <Text className="p-4 text-paragraph-md text-text-sub-600">Only hosts can wrap a plan up.</Text>
      </SafeAreaView>
    );

  const billsOn = detail.plan.bills_on;
  const taken = new Set([...wrap.people.map((p) => p.name.toLowerCase()), ...walkIns.map((w) => w.toLowerCase())]);

  async function finish(next: "bills" | "none") {
    setBusy(true);
    try {
      const d = await billsAction(slug, { action: "wrap", came: [...came], walk_ins: walkIns, next });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (next === "bills" && d.plan.bills_on) router.replace(`/p/${slug}/bills`);
      else {
        toast.success("That's a wrap");
        router.back();
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function addWalkIn() {
    const n = name.replace(/\s+/g, " ").trim().slice(0, 40);
    if (!n) return;
    if (taken.has(n.toLowerCase())) return toast.info(`${n}'s already on the list.`);
    setWalkIns([...walkIns, n].slice(0, 20));
    setName("");
  }

  return (
    <SafeAreaView className="flex-1" edges={["bottom"]}>
      <TopBar title="Wrap-up" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1">
        <ScrollView contentContainerClassName="gap-4 p-4 pb-8" keyboardShouldPersistTaps="handled">
          <View className="gap-1">
            <Text className="text-label-sm uppercase text-text-sub-600">{detail.plan.title} · wrap-up</Text>
            <Text accessibilityRole="header" className="text-title-h3 text-text-strong-950">
              Who actually came?
            </Text>
            <Text className="text-paragraph-md text-text-sub-600">
              {billsOn
                ? "Only people you tick can be added to bills or see how to pay you back. Nobody paid for anything, or it's sorted? Pick Nothing to split."
                : "Tick who came, so the plan remembers who was there."}
            </Text>
          </View>

          {wrap.state === "early" ? (
            <View className="flex-row gap-2 rounded-lg bg-information-lighter p-3">
              <Icon name="time-line" className="text-[18px] leading-[20px] text-information-dark" />
              <Text className="flex-1 text-paragraph-sm text-information-dark">
                It&rsquo;s set for {wrap.starts_label}. Wrapping up now ends the plan early: voting, RSVPs and reminders stop{billsOn ? ", and it moves on to bills" : ""}.
              </Text>
            </View>
          ) : null}

          <View className="rounded-lg border border-stroke-soft-200 bg-bg-white-0 px-4">
            {wrap.people.map((p, i) => {
              const on = came.has(p.id);
              const toggle = () => {
                Haptics.selectionAsync();
                const next = new Set(came);
                if (on) next.delete(p.id);
                else next.add(p.id);
                setCame(next);
              };
              return (
                <Pressable key={p.id} onPress={toggle} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${p.name} came`} className={i ? "border-t border-stroke-soft-200" : undefined}>
                  <View className="min-h-14 flex-row items-center gap-3 py-2">
                    <Monogram name={p.name} colour={p.colour} size={36} />
                    <View className="flex-1">
                      <Text className="text-label-md text-text-strong-950">{p.name}</Text>
                      <Text className="text-paragraph-sm text-text-sub-600">{p.note}</Text>
                    </View>
                    <Checkbox.Root checked={on} onCheckedChange={toggle} accessibilityLabel={`${p.name} came`} />
                  </View>
                </Pressable>
              );
            })}
            {walkIns.map((w) => (
              <View key={w} className="min-h-14 flex-row items-center gap-3 border-t border-stroke-soft-200 py-2">
                <Monogram name={w} colour="sun" size={36} />
                <View className="flex-1">
                  <Text className="text-label-md text-text-strong-950">{w}</Text>
                  <Text className="text-paragraph-sm text-text-sub-600">Came last minute</Text>
                </View>
                <Button.Root size="small" variant="neutral" mode="ghost" iconOnly accessibilityLabel={`Take ${w} off`} onPress={() => setWalkIns(walkIns.filter((x) => x !== w))}>
                  <Button.Icon name="close-line" />
                </Button.Root>
              </View>
            ))}
            <View className="flex-row items-center gap-2 border-t border-stroke-soft-200 py-3">
              <View className="flex-1">
                <Input.Root size="small">
                  <Input.Wrapper>
                    <Input.Input value={name} onChangeText={setName} placeholder="Someone not on the list" maxLength={40} returnKeyType="done" onSubmitEditing={addWalkIn} accessibilityLabel="Someone who came last minute" />
                  </Input.Wrapper>
                </Input.Root>
              </View>
              <Button.Root size="small" variant="neutral" mode="lighter" disabled={!name.trim()} onPress={addWalkIn}>
                <Button.Icon name="user-add-line" />
                Add
              </Button.Root>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <View className="gap-2 border-t border-stroke-soft-200 bg-bg-white-0 p-4">
        {billsOn ? (
          <>
            <Button.Root size="large" block disabled={busy} onPress={() => finish("bills")}>
              {busy ? "Saving…" : "On to bills"}
            </Button.Root>
            <Button.Root size="large" block variant="neutral" mode="lighter" disabled={busy} onPress={() => finish("none")}>
              Nothing to split
            </Button.Root>
          </>
        ) : (
          <Button.Root size="large" block disabled={busy} onPress={() => finish("none")}>
            That&rsquo;s a wrap
          </Button.Root>
        )}
      </View>
    </SafeAreaView>
  );
}
