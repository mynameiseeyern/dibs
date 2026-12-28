// The one thing to do next, under a plan's info cards (the web's app/p/[slug]/NextCard.tsx). What it
// says comes from the server (`next` on PlanDetail, rules in @dibs/shared/next-card); this draws it
// and runs its button. Black on a crew colour, the same in Light and Dark.

import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import type { PlanDetail } from "@dibs/shared/api";
import type { NextCard as Next, NextPerson } from "@dibs/shared/next-card";
import * as Avatar from "@/components/ui/avatar";
import * as Button from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast";
import { askDibbyAct } from "@/lib/api";
import { billsAction } from "@/lib/bills";
import { cn } from "@/utils/cn";

const BG: Record<Next["kind"], string> = { invite: "bg-crew-violet", nudge: "bg-crew-violet", soon: "bg-crew-mint", wrap: "bg-crew-sun" };

export function NextCard({ slug, next, share, apply, refresh }: { slug: string; next: Next; share: () => void; apply: (d: PlanDetail) => void; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [missed, setMissed] = useState<Set<string>>(new Set());

  async function nudge() {
    setBusy(true);
    try {
      apply(await askDibbyAct(slug, { action: "nudge" }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success("Nudged", { description: "Dibby let them know." });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function wrap() {
    setBusy(true);
    try {
      const d = await billsAction(slug, { action: "wrap", came: (next.people ?? []).filter((p) => !missed.has(p.id)).map((p) => p.id), walk_ins: [], next: next.bills ? "bills" : "none" });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      refresh();
      if (next.bills && d.plan.bills_on) router.push(`/p/${slug}/bills`);
      else toast.success("That's a wrap");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const toggle = (p: NextPerson) => {
    Haptics.selectionAsync();
    const to = new Set(missed);
    if (!to.delete(p.id)) to.add(p.id);
    setMissed(to);
  };

  return (
    <View className={cn("gap-4 rounded-[24px] p-5", BG[next.kind] ?? "bg-crew-violet")}>
      <View className="gap-0.5">
        <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px] tracking-[-0.3px] text-static-black">
          {next.title}
        </Text>
        <Text className="font-sans-medium text-[16px] leading-[22px] text-static-black">{next.body}</Text>
      </View>

      {next.message ? (
        <View className="ml-8 self-end rounded-[20px] rounded-br-[4px] bg-static-white px-4 py-3">
          <Text className="font-sans-medium text-[16px] leading-[22px] text-static-black">{next.message.text}</Text>
          <Text className="font-sans-semibold text-[16px] leading-[22px] text-static-black underline">{next.message.link}</Text>
        </View>
      ) : null}

      {next.people?.length ? (
        <View className="flex-row flex-wrap gap-x-4 gap-y-3">
          {(next.kind === "wrap" ? next.people : next.people.slice(0, 5)).map((p) => (next.kind === "wrap" ? <Came key={p.id} person={p} on={!missed.has(p.id)} onPress={() => toggle(p)} /> : <Waiting key={p.id} person={p} />))}
        </View>
      ) : null}

      {next.facts?.length ? (
        <View className="gap-3">
          {next.facts.map((f) => (
            <View key={f.sub} className="flex-row items-center gap-3">
              <View className="size-11 items-center justify-center rounded-[14px] bg-static-white">
                <Icon name={f.icon as IconName} className="text-[22px] leading-[22px] text-static-black" />
              </View>
              <View className="flex-1">
                <Text className="font-sans-bold text-[16px] leading-[21px] text-static-black">{f.text}</Text>
                <Text className="font-sans-medium text-[14px] leading-[19px] text-static-black">{f.sub}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {next.action ? (
        <Button.Root variant={next.kind === "invite" ? "dibs" : "primary"} size="large" block disabled={busy} onPress={next.action === "share" ? share : next.action === "nudge" ? nudge : wrap}>
          {next.cta}
        </Button.Root>
      ) : null}
      {next.kind === "wrap" ? (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/p/${slug}/wrap`)} className="-mb-3 -mt-2 min-h-11 items-center justify-center active:opacity-70">
          <Text className="font-sans-semibold text-[14px] leading-[20px] text-static-black">Someone else came, or nothing to split</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const first = (n: string) => n.split(" ")[0];

/** Hasn't said yet: a dashed ring. */
function Waiting({ person: p }: { person: NextPerson }) {
  return (
    <View className="min-w-[52px] items-center gap-1.5">
      <View className="size-[52px] items-center justify-center rounded-full border-2 border-dashed border-static-black">
        <Avatar.Root size="40" color={p.colour} name={p.name} />
      </View>
      <Text className="font-sans-semibold text-[14px] leading-[18px] text-static-black">{first(p.name)}</Text>
    </View>
  );
}

/** Ticked unless you tap them off. */
function Came({ person: p, on, onPress }: { person: NextPerson; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${p.name} came`} onPress={onPress} className="min-w-[52px] items-center gap-1.5">
      <View className={cn("size-[52px] items-center justify-center rounded-full border-2", on ? "border-primary-base" : "border-transparent")}>
        <View className={on ? undefined : "opacity-40"}>
          <Avatar.Root size="40" color={p.colour} name={p.name} />
        </View>
        {on ? (
          <View className="absolute -bottom-0.5 -right-0.5 size-[22px] items-center justify-center rounded-full border-2 border-crew-sun bg-primary-base">
            <Icon name="check-line" className="text-[14px] leading-[14px] text-static-white" />
          </View>
        ) : null}
      </View>
      <Text className={cn("font-sans-semibold text-[14px] leading-[18px] text-static-black", on ? "" : "line-through")}>{first(p.name)}</Text>
    </Pressable>
  );
}
