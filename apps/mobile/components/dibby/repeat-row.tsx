import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { EVERY_LABEL, MODE_HINT, MODE_LABEL, REPEAT_EVERY, REPEAT_MODES, type RepeatEvery, type RepeatMode, type RepeatState } from "@dibs/shared/repeats";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as Modal from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { getRepeat, setRepeat } from "@/lib/repeats";

/**
 * Edit plan → "Repeat", and under the plan when you've just made it (ARV-99): crew plans only. The organiser picks just this once, the same
 * spot again, or a fresh vote, and how often. Hidden for plans that aren't in a crew.
 */
export function RepeatRow({ slug, onlyIfCan = false }: { slug: string; /** Making a plan: show it only when the organiser can turn it on. */ onlyIfCan?: boolean }) {
  const [state, setState] = useState<RepeatState | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      getRepeat(slug)
        .then((s) => live && setState(s))
        .catch(() => live && setState(null));
      return () => {
        live = false;
      };
    }, [slug]),
  );

  if (!state?.crew || (onlyIfCan && !state.can)) return null;

  const save = async (mode: RepeatMode | null, every: RepeatEvery) => {
    setBusy(true);
    try {
      const next = await setRepeat(slug, { mode, every });
      setState(next);
      toast.success(next.label ? `Repeats ${next.label.charAt(0).toLowerCase()}${next.label.slice(1)}` : "Just this once, then");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save that. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const value = state.label ?? "Just this once";
  const options: { id: RepeatMode | "once"; label: string; sub: string }[] = [
    { id: "once", label: "Just this once", sub: "No next one." },
    ...REPEAT_MODES.map((m) => ({ id: m, label: MODE_LABEL[m], sub: MODE_HINT[m] })),
  ];
  const picked = state.mode ?? "once";

  return (
    <View className="gap-1">
      <Text accessibilityRole="header" className="pb-1 text-subheading-sm uppercase text-text-soft-400">
        Repeat
      </Text>
      <View className="rounded-lg border border-stroke-soft-200 bg-bg-white-0 px-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Repeat: ${value}`}
          disabled={!state.can && !state.mode}
          onPress={() => (state.can ? setOpen(true) : toast.error(state.reason ?? "You can't change that."))}
          className="min-h-12 flex-row items-center gap-3 py-3 active:opacity-70"
        >
          <Text className="w-28 text-label-sm text-text-sub-600">Repeat</Text>
          <Text numberOfLines={1} className="flex-1 text-paragraph-md text-text-strong-950">
            {value}
          </Text>
          {state.can ? <Icon name="arrow-right-s-line" className="text-[20px] leading-[22px] text-text-soft-400" /> : null}
        </Pressable>
      </View>
      <Text className="pt-1 text-paragraph-xs text-text-soft-400">
        {state.can
          ? "The next one goes up once this one starts, and the crew hears about it. Can't make one? Call that one off."
          : (state.reason ?? "")}
      </Text>

      <Modal.Root open={open} onOpenChange={(o) => !o && setOpen(false)}>
        <Modal.Content>
          <Modal.Header title="Repeat this plan?" description="Same name, time and crew each time. You can stop it whenever." />
          <Modal.Body>
            <View className="gap-4">
              <View className="gap-2">
                {options.map((o) => (
                  <Pressable
                    key={o.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: picked === o.id, disabled: busy }}
                    disabled={busy}
                    onPress={() => picked !== o.id && save(o.id === "once" ? null : o.id, state.every)}
                    className={`min-h-12 flex-row items-center gap-3 rounded-lg border p-3 active:opacity-80 ${picked === o.id ? "border-primary-base bg-primary-lighter" : "border-stroke-soft-200 bg-bg-white-0"}`}
                  >
                    <View className="flex-1 gap-0.5">
                      <Text className="text-label-md text-text-strong-950">{o.label}</Text>
                      <Text className="text-paragraph-xs text-text-sub-600">{o.sub}</Text>
                    </View>
                    {picked === o.id ? <Icon name="check-line" className="text-[20px] leading-[22px] text-primary-dark" /> : null}
                  </Pressable>
                ))}
              </View>
              {state.mode ? (
                <View className="gap-2">
                  <Text className="text-label-sm text-text-sub-600">How often</Text>
                  <View className="flex-row gap-2">
                    {REPEAT_EVERY.map((e) => (
                      <Pressable
                        key={e}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: state.every === e, disabled: busy }}
                        disabled={busy}
                        onPress={() => state.every !== e && save(state.mode, e)}
                        className={`min-h-11 flex-1 items-center justify-center rounded-lg border px-2 active:opacity-80 ${state.every === e ? "border-primary-base bg-primary-lighter" : "border-stroke-soft-200 bg-bg-white-0"}`}
                      >
                        <Text className="text-label-sm text-text-strong-950">{EVERY_LABEL[e]}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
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
