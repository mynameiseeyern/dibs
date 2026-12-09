import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { PLAN_TYPES, TYPE_HINT, TYPE_LABEL, type PlanType, type PlanTypeState } from "@dibs/shared/plan-types";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as Modal from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { getPlanType, setPlanType } from "@/lib/plan-types";

/**
 * Edit plan → "Who it's for" (ARV-45): one-on-one, group or hosted. Switching resets spots and
 * plus-ones to that type's defaults (never bumping anyone going); `onChanged` reloads the screen.
 */
export function TypeRow({ slug, onChanged }: { slug: string; onChanged: () => void }) {
  const [state, setState] = useState<PlanTypeState | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      getPlanType(slug)
        .then((s) => live && setState(s))
        .catch(() => live && setState(null));
      return () => {
        live = false;
      };
    }, [slug])
  );
  if (!state?.can) return null;

  async function pick(type: PlanType) {
    setBusy(true);
    try {
      setState(await setPlanType(slug, type));
      toast.success(`Now: ${TYPE_LABEL[type].toLowerCase()}`);
      setOpen(false);
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="gap-1">
      <Text accessibilityRole="header" className="pb-1 text-subheading-sm uppercase text-text-soft-400">
        Who it&rsquo;s for
      </Text>
      <View className="rounded-lg border border-stroke-soft-200 bg-bg-white-0 px-3">
        <Pressable accessibilityRole="button" accessibilityLabel={`Who it's for: ${state.label}`} onPress={() => setOpen(true)} className="min-h-12 flex-row items-center gap-3 py-3 active:opacity-70">
          <Text className="w-28 text-label-sm text-text-sub-600">Type</Text>
          <Text numberOfLines={1} className="flex-1 text-paragraph-md text-text-strong-950">
            {state.label}
          </Text>
          <Icon name="arrow-right-s-line" className="text-[20px] leading-[22px] text-text-soft-400" />
        </Pressable>
      </View>

      <Modal.Root open={open} onOpenChange={(o) => !o && setOpen(false)}>
        <Modal.Content>
          <Modal.Header title="Who's it for?" description="Changing it resets spots and plus-ones to suit. Nobody already going gets bumped." />
          <Modal.Body>
            <View className="gap-2">
              {PLAN_TYPES.map((t) => (
                <Pressable
                  key={t}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: state.type === t, disabled: busy }}
                  disabled={busy}
                  onPress={() => state.type !== t && pick(t)}
                  className={`min-h-12 flex-row items-center gap-3 rounded-lg border p-3 active:opacity-80 ${state.type === t ? "border-primary-base bg-primary-lighter" : "border-stroke-soft-200 bg-bg-white-0"}`}
                >
                  <View className="flex-1 gap-0.5">
                    <Text className="text-label-md text-text-strong-950">{TYPE_LABEL[t]}</Text>
                    <Text className="text-paragraph-xs text-text-sub-600">{TYPE_HINT[t]}</Text>
                  </View>
                  {state.type === t ? <Icon name="check-line" className="text-[20px] leading-[22px] text-primary-dark" /> : null}
                </Pressable>
              ))}
            </View>
          </Modal.Body>
          <Modal.Footer>
            <Button.Root variant="neutral" mode="lighter" size="large" block onPress={() => setOpen(false)}>
              Done
            </Button.Root>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>
    </View>
  );
}
