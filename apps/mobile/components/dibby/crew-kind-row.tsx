import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { CREW_KINDS, CREW_KIND_COPY, asCrewKind, type CrewKind } from "@dibs/shared/crew-kinds";
import type { CrewDetail } from "@dibs/shared/crews";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as Modal from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { updateCrew } from "@/lib/crews";

// The same art as the picker when a crew's made (app/crews/new.tsx).
const KIND_ART: Record<CrewKind, number> = {
  mates: require("../../assets/dibby/crew/kinds/mates.webp"),
  sports: require("../../assets/dibby/crew/kinds/sports.webp"),
  house: require("../../assets/dibby/crew/kinds/house.webp"),
  trip: require("../../assets/dibby/crew/kinds/trip.webp"),
  club: require("../../assets/dibby/crew/kinds/club.webp"),
  work: require("../../assets/dibby/crew/kinds/work.webp"),
};

/**
 * Crew settings: what kind of crew it is (owner only). The kind only sets defaults for new plans
 * (crew-kinds.ts), so changing it never touches plans already made.
 */
export function CrewKindRow({ detail, onChange }: { detail: CrewDetail; onChange: (d: CrewDetail) => void }) {
  const kind = asCrewKind(detail.crew.kind);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<CrewKind>(kind);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (picked === kind) return setOpen(false);
    setBusy(true);
    try {
      onChange(await updateCrew(detail.crew.id, { kind: picked }));
      setOpen(false);
      toast.success(`It's a ${CREW_KIND_COPY[picked].label.toLowerCase()} crew now`);
    } catch (e) {
      toast.error("Couldn't change that", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Kind of crew: ${CREW_KIND_COPY[kind].label}`}
        onPress={() => {
          setPicked(kind);
          setOpen(true);
        }}
        className="min-h-11 flex-row items-center gap-3"
      >
        <View className="flex-1 gap-0.5">
          <Text className="text-label-md text-text-strong-950">Kind of crew</Text>
          <Text className="text-paragraph-sm text-text-sub-600">{CREW_KIND_COPY[kind].label}</Text>
        </View>
        <Icon name="arrow-right-s-line" className="text-[20px] text-text-soft-400" />
      </Pressable>

      <Modal.Root open={open} onOpenChange={(o) => !o && setOpen(false)}>
        <Modal.Content>
          <Modal.Header title="What kind of crew is it?" description="It sets things up for new plans. Plans you've already made stay as they are." />
          <Modal.Body>
            <View accessibilityRole="radiogroup" className="gap-2">
              {CREW_KINDS.map((k) => {
                const on = picked === k;
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${CREW_KIND_COPY[k].label}. ${CREW_KIND_COPY[k].line}`}
                    onPress={() => setPicked(k)}
                    className={`min-h-14 flex-row items-center gap-3 overflow-hidden rounded-lg border-2 bg-bg-white-0 pr-3 active:opacity-80 ${on ? "border-primary-base" : "border-stroke-soft-200"}`}
                  >
                    <View className="h-14 w-16 overflow-hidden bg-bg-weak-50">
                      <Image source={KIND_ART[k]} style={{ width: "100%", height: "100%", transform: [{ scale: 1.12 }] }} contentFit="cover" accessible={false} />
                    </View>
                    <View className="flex-1 gap-0.5 py-2">
                      <Text className="text-label-md text-text-strong-950">{CREW_KIND_COPY[k].label}</Text>
                      <Text className="text-paragraph-xs text-text-sub-600">{CREW_KIND_COPY[k].line}</Text>
                    </View>
                    {on ? <Icon name="check-line" className="text-[20px] leading-[22px] text-primary-base" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </Modal.Body>
          <Modal.Footer>
            <Button.Root size="large" block disabled={busy} onPress={save}>
              {busy ? "Saving…" : picked === kind ? "Done" : `Make it ${CREW_KIND_COPY[picked].label.toLowerCase()}`}
            </Button.Root>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>
    </>
  );
}
