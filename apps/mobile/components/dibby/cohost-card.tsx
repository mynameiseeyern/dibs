// A co-host's answer (the web's CohostCard). They're going by being one, so there are no RSVP
// buttons, just a way out: saying you can't go also ends co-hosting, so it asks first.

import { useState } from "react";
import { Alert, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import type { PlanDetail } from "@dibs/shared/api";
import * as Card from "@/components/dibby/card";
import * as Button from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { setRsvp } from "@/lib/api";

export function CohostCard({ slug, apply }: { slug: string; apply: (d: PlanDetail) => void }) {
  const [busy, setBusy] = useState(false);

  async function cantGo() {
    setBusy(true);
    try {
      apply(await setRsvp(slug, "out"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } catch (e) {
      toast.error("Couldn't change that", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  const ask = () =>
    Alert.alert("Can't make it?", "Your spot's freed up, you stop co-hosting, and the chat hears about it. If you can come after all, tap I'm in. The organiser can make you a co-host again.", [
      { text: "Never mind", style: "cancel" },
      { text: "I can't go", style: "destructive", onPress: cantGo },
    ]);

  return (
    <Card.Root>
      <View className="gap-3">
        <Text accessibilityRole="header" className="text-label-md text-text-strong-950">
          You&apos;re in, and co-hosting
        </Text>
        <Button.Root variant="neutral" mode="lighter" block disabled={busy} onPress={ask}>
          {busy ? "Saving…" : "I can't go"}
        </Button.Root>
      </View>
    </Card.Root>
  );
}
