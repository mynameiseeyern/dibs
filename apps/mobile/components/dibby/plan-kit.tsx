import { useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import type { PlanDetail } from "@dibs/shared/api";
import type { BringItem, PlanKitDetail } from "@dibs/shared/plan-kits";
import * as Button from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast";
import { claimBringItem, getKit } from "@/lib/kit";

const icon = (webIcon: string) => webIcon.replace(/^ri-/, "") as IconName;

/**
 * The plan's kit on the plan screen (P-ARV-7), the same as the web's KitSection: the kind's details
 * (meeting point, dress code, tickets…), the private note for people going, and the bring list.
 * Only for people on the plan. Loads again whenever the plan does (say, after you answer).
 */
export function PlanKit({ slug, detail }: { slug: string; detail: PlanDetail }) {
  const [kit, setKit] = useState<PlanKitDetail | null>(null);
  const onPlan = Boolean(detail.me);
  const status = detail.plan.status;
  const rsvp = detail.me?.rsvp;

  useEffect(() => {
    if (!onPlan) return;
    let live = true;
    getKit(slug)
      .then((k) => live && setKit(k))
      // Servers from before kits, or not on the plan: just nothing here.
      .catch(() => live && setKit(null));
    return () => {
      live = false;
    };
  }, [slug, onPlan, status, rsvp]);

  // Left the plan: nothing here, whatever was loaded before.
  if (!kit || !onPlan) return null;
  const hasList = kit.features_on.includes("bring_list") || kit.bring.length > 0;
  if (!kit.details.length && !kit.private_note && !kit.private_note_hidden && !hasList) return null;

  return (
    <View className="gap-4 rounded-lg border border-stroke-soft-200 bg-bg-white-0 p-4">
      {kit.details.length ? (
        <View className="gap-2">
          {kit.details.map((d) => (
            <View key={d.id} className="flex-row items-start gap-2">
              <Icon name={icon(d.icon)} className="text-[18px] leading-[20px] text-text-sub-600" />
              <Text className="text-label-sm text-text-sub-600">{d.label}</Text>
              {d.id === "tickets" ? (
                <Pressable accessibilityRole="link" onPress={() => Linking.openURL(d.value)} hitSlop={12}>
                  <Text className="text-paragraph-sm text-primary-base underline">Get tickets</Text>
                </Pressable>
              ) : (
                <Text className="flex-1 text-paragraph-sm text-text-strong-950">{d.value}</Text>
              )}
            </View>
          ))}
        </View>
      ) : null}

      {kit.private_note ? (
        <View className="gap-1">
          <View className="flex-row items-center gap-1.5">
            <Icon name="lock-2-line" className="text-[16px] leading-[18px] text-text-sub-600" />
            <Text className="text-label-sm text-text-strong-950">Private details</Text>
          </View>
          <Text selectable className="text-paragraph-sm text-text-strong-950">
            {kit.private_note}
          </Text>
          <Text className="text-paragraph-xs text-text-soft-400">Only people going can see this.</Text>
        </View>
      ) : kit.private_note_hidden ? (
        <View className="flex-row items-start gap-1.5">
          <Icon name="lock-2-line" className="text-[16px] leading-[20px] text-text-sub-600" />
          <Text className="flex-1 text-paragraph-sm text-text-sub-600">There are private details, like where to buzz. Say you&apos;re going to see them.</Text>
        </View>
      ) : null}

      {hasList ? <Bring slug={slug} kit={kit} setKit={setKit} /> : null}
    </View>
  );
}

function Bring({ slug, kit, setKit }: { slug: string; kit: PlanKitDetail; setKit: (k: PlanKitDetail) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const open = kit.bring.filter((i) => !i.claimed_by).length;

  async function toggle(i: BringItem) {
    setBusy(i.id);
    try {
      setKit(await claimBringItem(slug, i.id, !i.mine));
      if (!i.mine) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        toast.success(`Dibs on ${i.label}`);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-2">
        <Text accessibilityRole="header" className="text-label-md text-text-strong-950">
          What to bring
        </Text>
        {kit.bring.length ? <Text className="text-paragraph-xs text-text-sub-600">{open ? `${open} still up for grabs` : "All sorted"}</Text> : null}
      </View>
      {kit.bring.length === 0 ? (
        kit.is_host ? (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/p/${slug}/edit` as never)} className="min-h-11 justify-center">
            <Text className="text-paragraph-sm text-primary-base">Nothing on the list yet. Add what&apos;s needed</Text>
          </Pressable>
        ) : (
          <Text className="text-paragraph-sm text-text-sub-600">Nothing on the list yet.</Text>
        )
      ) : (
        kit.bring.map((i, n) => {
          const theirs = i.claimed_by && !i.mine;
          return (
            <View key={i.id} className={`min-h-[52px] flex-row items-center gap-3 ${n ? "border-t border-stroke-soft-200" : ""}`}>
              <Text className="flex-1 text-paragraph-md text-text-strong-950">{i.label}</Text>
              {theirs ? (
                <Text className="text-paragraph-xs text-text-sub-600">{i.claimed_by!.name}&apos;s bringing it</Text>
              ) : kit.can_claim ? (
                <Button.Root
                  size="small"
                  variant={i.mine ? "neutral" : "primary"}
                  mode={i.mine ? "stroke" : "lighter"}
                  disabled={busy !== null}
                  accessibilityState={{ selected: i.mine }}
                  onPress={() => toggle(i)}
                >
                  {busy === i.id ? "…" : i.mine ? "You're on it · drop" : "Call dibs"}
                </Button.Root>
              ) : null}
            </View>
          );
        })
      )}
      {!kit.can_claim && open ? <Text className="text-paragraph-xs text-text-soft-400">Say you&apos;re going to call dibs on something.</Text> : null}
    </View>
  );
}
