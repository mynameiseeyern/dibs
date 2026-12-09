// New feedback (P-ARV-4): pick Bug, Idea or Something else, write it, add up to 3 screenshots.
// It becomes its own thread with a status. From an update's Reply, it says which update.

import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { MAX_BODY, MAX_PHOTOS, type FeedbackKind } from "@dibs/shared/inbox";
import * as Button from "@/components/ui/button";
import * as Textarea from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { Choice } from "@/components/dibby/flow";
import { PickedShot } from "@/components/dibby/inbox-bits";
import { KeyboardRoot, KeyboardSpacer } from "@/components/dibby/keyboard-spacer";
import { TopBar } from "@/components/dibby/top-bar";
import { pickShots, sendFeedback, uploadShot, type Picked } from "@/lib/inbox";

const KINDS: { kind: FeedbackKind; label: string; hint: string; icon: "bug-line" | "lightbulb-line" | "chat-smile-2-line" }[] = [
  { kind: "bug", label: "Bug", hint: "What happened, and what did you expect? A screenshot helps heaps.", icon: "bug-line" },
  { kind: "idea", label: "Idea", hint: "What do you wish it did?", icon: "lightbulb-line" },
  { kind: "other", label: "Something else", hint: "Anything at all.", icon: "chat-smile-2-line" },
];

export default function NewFeedback() {
  const params = useLocalSearchParams<{ update?: string; title?: string }>();
  const replyTo = typeof params.update === "string" ? params.update : null;
  const [kind, setKind] = useState<FeedbackKind | null>(replyTo ? "other" : null);
  const [body, setBody] = useState("");
  const [shots, setShots] = useState<Picked[]>([]);
  const [sending, setSending] = useState(false);
  const { bottom } = useSafeAreaInsets();
  const hint = KINDS.find((k) => k.kind === kind)?.hint ?? "Pick one above.";

  async function send() {
    if (!kind || !body.trim()) return;
    setSending(true);
    try {
      const photos: string[] = [];
      for (const s of shots) photos.push(await uploadShot(s));
      const res = await sendFeedback({ kind, body, photos, reply_to_update: replyTo });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success("Sent. It comes straight to me.");
      router.replace(`/inbox/${res.thread.id}`);
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      toast.error((e as Error).message);
      setSending(false);
    }
  }

  return (
    <KeyboardRoot>
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <TopBar title="New feedback" />
        <ScrollView contentContainerClassName="gap-5 p-4" keyboardShouldPersistTaps="handled">
          {replyTo && params.title ? <Text className="text-paragraph-sm text-text-sub-600">Replying to “{params.title}”</Text> : null}
          {!replyTo ? (
            <View className="gap-2">
              <Text className="text-label-sm text-text-strong-950">{"What's it about?"}</Text>
              <View className="flex-row flex-wrap gap-2">
                {KINDS.map((k) => (
                  <Choice key={k.kind} label={k.label} icon={k.icon} selected={kind === k.kind} onPress={() => setKind(k.kind)} />
                ))}
              </View>
            </View>
          ) : null}

          <View className="gap-2">
            <Textarea.Root rows={6} value={body} onChangeText={setBody} maxLength={MAX_BODY} placeholder={hint} accessibilityLabel="Your feedback">
              <Textarea.CharCounter current={body.length} max={MAX_BODY} />
            </Textarea.Root>
          </View>

          <View className="gap-2">
            <View className="flex-row flex-wrap gap-2">
              {shots.map((s, i) => (
                <PickedShot key={s.uri} uri={s.uri} onRemove={() => setShots(shots.filter((_, j) => j !== i))} />
              ))}
            </View>
            {shots.length < MAX_PHOTOS ? (
              <Button.Root variant="neutral" mode="lighter" className="self-start" onPress={async () => setShots([...shots, ...(await pickShots(MAX_PHOTOS - shots.length))])}>
                <Button.Icon name="image-add-line" />
                {shots.length ? "Add another screenshot" : "Add a screenshot"}
              </Button.Root>
            ) : null}
            <Text className="text-paragraph-xs text-text-soft-400">{"Only you and me can see them. The app version and your phone's OS go with it, so I can find the bug."}</Text>
          </View>
        </ScrollView>
        <View className="p-4">
          <Button.Root size="large" block disabled={!kind || !body.trim() || sending} onPress={send}>
            {sending ? "Sending…" : "Send"}
          </Button.Root>
        </View>
        <KeyboardSpacer less={bottom} />
      </SafeAreaView>
    </KeyboardRoot>
  );
}
