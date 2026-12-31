// Long-press a plan on the home screen: a quick look in a sheet, without leaving the list.
// When and where, who's in (faces with names), then Open plan and the same quick action the row
// swipes to. Swipes are hard to find, so this is the way in that you can see.

import { ScrollView, Text, View } from "react-native";
import type { MyPlan } from "@dibs/shared/api";
import * as Avatar from "@/components/ui/avatar";
import * as Button from "@/components/ui/button";
import * as Modal from "@/components/ui/modal";
import { Icon } from "@/components/ui/icon";
import { whenLong } from "@/lib/dates";

export function PlanPeek({
  plan,
  onClose,
  onOpen,
  onCantGo,
  onCallOff,
}: {
  plan: MyPlan | null;
  onClose: () => void;
  onOpen: (p: MyPlan) => void;
  onCantGo?: ((p: MyPlan) => void) | null;
  onCallOff?: ((p: MyPlan) => void) | null;
}) {
  const p = plan;
  const when = p ? whenLong(p.starts_at, p.duration_mins) : null;
  const where = p ? (p.place ?? p.area) : null;
  return (
    <Modal.Root open={Boolean(p)} onOpenChange={(o) => !o && onClose()}>
      <Modal.Content>
        {p ? (
          <>
            <Modal.Header>
              <View className="flex-1 gap-1">
                <Text className="text-paragraph-sm text-text-sub-600">{p.status_label ?? (p.voting ? "Voting" : "Locked in")}</Text>
                <Modal.Title className="text-title-h4">{p.title}</Modal.Title>
              </View>
            </Modal.Header>
            <Modal.Body>
              <View className="gap-4">
                <View className="gap-2">
                  <Fact icon="calendar-line" text={when ?? "Day still being sorted"} muted={!when} />
                  <Fact icon="map-pin-line" text={where ?? (p.voting ? "Place up for a vote" : "Place to come")} muted={!where} />
                </View>
                <View className="gap-2">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-label-sm text-text-strong-950">Who&rsquo;s in</Text>
                    <Text className="text-paragraph-sm text-text-sub-600">{p.going} in</Text>
                  </View>
                  {p.faces && p.faces.length ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3">
                      {p.faces.map((f, i) => (
                        <View key={`${f.name}-${i}`} className="w-14 items-center gap-1">
                          <Avatar.Root size="40" color={f.colour} name={f.name} />
                          <Text numberOfLines={1} className="text-paragraph-xs text-text-sub-600">
                            {f.name.split(" ")[0]}
                          </Text>
                        </View>
                      ))}
                    </ScrollView>
                  ) : (
                    <Text className="text-paragraph-sm text-text-soft-400">No one yet. Drop the link in the chat.</Text>
                  )}
                </View>
              </View>
            </Modal.Body>
            <Modal.Footer>
              <Button.Root size="large" block onPress={() => onOpen(p)}>
                Open plan
              </Button.Root>
              {onCantGo ? (
                <Button.Root variant="neutral" mode="stroke" size="large" block onPress={() => onCantGo(p)}>
                  <Button.Icon name="close-circle-line" />
                  Can&rsquo;t go
                </Button.Root>
              ) : null}
              {onCallOff ? (
                <Button.Root variant="error" mode="lighter" size="large" block onPress={() => onCallOff(p)}>
                  <Button.Icon name="forbid-line" />
                  Call it off
                </Button.Root>
              ) : null}
            </Modal.Footer>
          </>
        ) : null}
      </Modal.Content>
    </Modal.Root>
  );
}

function Fact({ icon, text, muted }: { icon: "calendar-line" | "map-pin-line"; text: string; muted?: boolean }) {
  return (
    <View className="flex-row items-center gap-2">
      <Icon name={icon} className="text-text-soft-400" />
      <Text className={muted ? "text-paragraph-md text-text-soft-400" : "text-paragraph-md text-text-sub-600"}>{text}</Text>
    </View>
  );
}
