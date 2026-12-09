// One feedback thread (P-ARV-4): its status, the messages both ways, status lines, and a composer.
// Opening it marks Ee's replies read. Replying to something Fixed or Closed reopens it.

import { useCallback, useRef, useState, type ComponentRef } from "react";
import { Image, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { KIND_LABEL, MAX_BODY, MAX_PHOTOS, type FeedbackThread, type InboxMessage } from "@dibs/shared/inbox";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast";
import { dayStamp, PickedShot, Shot, StatusChip } from "@/components/dibby/inbox-bits";
import { KeyboardRoot, KeyboardSpacer } from "@/components/dibby/keyboard-spacer";
import { TopBar } from "@/components/dibby/top-bar";
import { getThread, pickShots, sendMessage, uploadShot, type Picked } from "@/lib/inbox";
import { useColour } from "@/lib/theme";
import { cn } from "@/utils/cn";

const DIBBY_FACE = require("@dibs/ui/assets/logos/export/dibby-ai-member-256.png");

const clock = (iso: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\s/g, "").toLowerCase();

export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<FeedbackThread | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [shots, setShots] = useState<Picked[]>([]);
  const [sending, setSending] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { bottom } = useSafeAreaInsets();
  const placeholder = useColour("text-soft-400");

  const load = useCallback(async () => {
    try {
      setData(await getThread(id));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function send() {
    if (!body.trim() || sending) return;
    setSending(true);
    try {
      const photos: string[] = [];
      for (const s of shots) photos.push(await uploadShot(s));
      setData(await sendMessage(id, body, photos));
      setBody("");
      setShots([]);
      Haptics.selectionAsync();
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const thread = data?.thread;
  return (
    <KeyboardRoot>
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <TopBar title={thread ? KIND_LABEL[thread.kind] : ""} />
        <ScrollView ref={scroll} contentContainerClassName="gap-3 p-4" onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })} keyboardShouldPersistTaps="handled">
          {error && !data ? <Text className="text-paragraph-md text-text-sub-600">{error}</Text> : null}
          {thread ? (
            <View className="gap-2 pb-2">
              <Text accessibilityRole="header" className="text-title-h4 text-text-strong-950">
                {thread.title}
              </Text>
              <StatusChip status={thread.status} />
            </View>
          ) : null}
          {data?.messages.map((m, i) => <Message key={m.id} m={m} prev={data.messages[i - 1]} />)}
          {thread && (thread.status === "fixed" || thread.status === "closed") ? (
            <Text className="text-center text-paragraph-xs text-text-soft-400">Still happening? Reply and it opens again.</Text>
          ) : null}
        </ScrollView>

        {data ? (
          <View className="gap-2 border-t border-stroke-soft-200 bg-bg-white-0 px-4 pb-3 pt-2">
            {shots.length ? (
              <View className="flex-row gap-2">
                {shots.map((s, i) => (
                  <PickedShot key={s.uri} uri={s.uri} onRemove={() => setShots(shots.filter((_, j) => j !== i))} />
                ))}
              </View>
            ) : null}
            <View className="flex-row items-end gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add a screenshot"
                disabled={shots.length >= MAX_PHOTOS}
                onPress={async () => setShots([...shots, ...(await pickShots(MAX_PHOTOS - shots.length))])}
                className="size-11 items-center justify-center rounded-full active:opacity-60"
              >
                <Icon name="image-add-line" className={cn("text-[22px] leading-[22px]", shots.length >= MAX_PHOTOS ? "text-text-disabled-300" : "text-text-sub-600")} />
              </Pressable>
              <TextInput
                value={body}
                onChangeText={setBody}
                multiline
                maxLength={MAX_BODY}
                placeholder="Reply…"
                placeholderTextColor={placeholder}
                accessibilityLabel="Reply"
                className="max-h-32 min-h-11 flex-1 rounded-2xl bg-bg-weak-50 px-4 py-2.5 text-paragraph-md text-text-strong-950"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send"
                disabled={!body.trim() || sending}
                onPress={send}
                className={cn("size-11 items-center justify-center rounded-full active:opacity-80", body.trim() && !sending ? "bg-primary-base" : "bg-bg-soft-200")}
              >
                <Icon name="send-plane-2-line" className={cn("text-[20px] leading-[20px]", body.trim() && !sending ? "text-static-white" : "text-text-disabled-300")} />
              </Pressable>
            </View>
          </View>
        ) : null}
        <KeyboardSpacer less={bottom} />
      </SafeAreaView>
    </KeyboardRoot>
  );
}

function Message({ m, prev }: { m: InboxMessage; prev?: InboxMessage }) {
  const newDay = !prev || dayStamp(prev.created_at) !== dayStamp(m.created_at);
  const day = newDay ? <Text className="pt-2 text-center text-label-xs uppercase text-text-soft-400">{dayStamp(m.created_at)}</Text> : null;
  if (m.from === "system") {
    return (
      <>
        {day}
        <View className="flex-row items-center justify-center gap-1.5 py-1">
          <Icon name="checkbox-circle-line" className="text-[14px] leading-[14px] text-text-soft-400" />
          <Text className="text-paragraph-xs text-text-sub-600">{m.body}</Text>
        </View>
      </>
    );
  }
  const mine = m.from === "person";
  return (
    <>
      {day}
      <View className={cn("max-w-[85%] gap-1", mine ? "self-end items-end" : "self-start items-start")}>
        {!mine ? (
          <View className="flex-row items-center gap-1.5 px-1">
            <Image source={DIBBY_FACE} accessibilityIgnoresInvertColors style={{ width: 18, height: 18, borderRadius: 9 }} />
            <Text className="text-label-xs text-text-sub-600">{m.author}</Text>
          </View>
        ) : null}
        <View className={cn("rounded-2xl px-4 py-2.5", mine ? "rounded-br-md bg-primary-base" : "rounded-bl-md bg-bg-weak-50")}>
          <Text className={cn("text-paragraph-md", mine ? "text-static-white" : "text-text-strong-950")}>{m.body}</Text>
        </View>
        {m.photos?.length ? (
          <View className="flex-row flex-wrap gap-2">
            {m.photos.map((p) => (
              <Shot key={p} path={p} size={72} />
            ))}
          </View>
        ) : null}
        <Text className="px-1 text-paragraph-xs text-text-soft-400">{clock(m.created_at)}</Text>
      </View>
    </>
  );
}
