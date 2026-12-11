// Updates (P-ARV-4): updates from the team at the top, then your feedback threads,
// each with a status you can follow. Accounts only.

import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { isDone, KIND_LABEL, type FeedbackThreadSummary, type InboxResponse } from "@dibs/shared/inbox";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TopBar } from "@/components/dibby/top-bar";
import { ReactionBar, RequestList } from "@/components/dibby/community";
import { dayStamp, StatusChip, UpdateCard } from "@/components/dibby/inbox-bits";
import { getInbox, INBOX_NAME, markUpdatesRead } from "@/lib/inbox";
import { useSession } from "@/lib/session";
import { runningVersion } from "@/lib/whats-new";

type Load = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ok"; inbox: InboxResponse };

export default function Inbox() {
  const { state } = useSession();
  const signedIn = state.status === "signedIn";
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const fetchInbox = useCallback(async () => {
    if (!signedIn) return;
    try {
      const inbox = await getInbox();
      setLoad({ kind: "ok", inbox });
      // Seen now: the dot on the home row goes. They stay marked New on screen until next time.
      if (inbox.updates.some((u) => u.unread)) markUpdatesRead().catch(() => {});
    } catch (e) {
      setLoad((prev) => (prev.kind === "ok" ? prev : { kind: "error", message: (e as Error).message }));
    }
  }, [signedIn]);

  useFocusEffect(
    useCallback(() => {
      fetchInbox();
    }, [fetchInbox]),
  );

  if (!signedIn) {
    return (
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <TopBar title={INBOX_NAME} />
        <View className="flex-1 gap-2 p-4 pt-8">
          <Text accessibilityRole="header" className="text-title-h3 text-text-strong-950">
            Sign in to send feedback
          </Text>
          <Text className="text-paragraph-lg text-text-sub-600">Updates and your feedback live with your account, so replies find you on any phone.</Text>
        </View>
        <View className="p-4">
          <Button.Root size="large" block onPress={() => router.replace("/sign-in")}>
            Sign in
          </Button.Root>
        </View>
      </SafeAreaView>
    );
  }

  const inbox = load.kind === "ok" ? load.inbox : null;
  const open = inbox?.threads.filter((t) => !isDone(t.status)) ?? [];
  const done = inbox?.threads.filter((t) => isDone(t.status)) ?? [];

  return (
    <SafeAreaView className="flex-1" edges={["bottom"]}>
      <TopBar title={INBOX_NAME} />
      <ScrollView
        contentContainerClassName="gap-6 p-4"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await fetchInbox();
              setRefreshing(false);
            }}
          />
        }
      >
        {load.kind === "error" ? <Text className="text-paragraph-md text-text-sub-600">{load.message}</Text> : null}

        {inbox ? (
          <>
            {inbox.updates.length ? (
              <View className="gap-3">
                <Text accessibilityRole="header" className="text-title-h5 text-text-strong-950">
                  What's new
                </Text>
                {inbox.updates.map((u) => (
                  <UpdateCard key={u.id} update={u} onReply={() => router.push({ pathname: "/inbox/new", params: { update: u.id, title: u.title } })}>
                    {u.reactions ? <ReactionBar updateId={u.id} reactions={u.reactions} /> : null}
                  </UpdateCard>
                ))}
              </View>
            ) : null}
            {inbox.requests?.length ? (
              <View className="gap-3">
                <View className="gap-1">
                  <Text accessibilityRole="header" className="text-title-h5 text-text-strong-950">
                    Vote on what's next
                  </Text>
                  <Text className="text-paragraph-md text-text-sub-600">Tap the ones you want. It helps me pick what to build.</Text>
                </View>
                <RequestList requests={inbox.requests} />
              </View>
            ) : null}
            <View className="gap-3">
              <Text accessibilityRole="header" className="text-title-h5 text-text-strong-950">
                Your feedback
              </Text>
              {inbox.threads.length === 0 ? (
                <Text className="text-paragraph-md text-text-sub-600">Nothing yet. Found a bug or got an idea? Tap New feedback. It comes straight to me.</Text>
              ) : (
                open.map((t) => <ThreadRow key={t.id} t={t} />)
              )}
              {done.length ? (
                <>
                  <Text className="pt-2 text-label-sm text-text-soft-400">Done</Text>
                  {done.map((t) => (
                    <ThreadRow key={t.id} t={t} />
                  ))}
                </>
              ) : null}
            </View>
            <RunningVersion />
          </>
        ) : null}
      </ScrollView>
      <View className="p-4">
        <Button.Root size="large" block onPress={() => router.push("/inbox/new")}>
          <Button.Icon name="feedback-line" />
          New feedback
        </Button.Root>
      </View>
    </SafeAreaView>
  );
}

function ThreadRow({ t }: { t: FeedbackThreadSummary }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.title}, ${KIND_LABEL[t.kind]}${t.unread ? ", new reply" : ""}`}
      onPress={() => router.push(`/inbox/${t.id}`)}
      className="flex-row items-center gap-3 rounded-lg border border-stroke-soft-200 bg-bg-white-0 p-4 active:opacity-80"
    >
      <View className="flex-1 gap-1.5">
        <View className="flex-row items-center gap-2">
          {t.unread ? <View className="size-2 rounded-full bg-primary-base" /> : null}
          <Text numberOfLines={1} className="flex-1 text-label-md text-text-strong-950">
            {t.title}
          </Text>
          <Text className="text-paragraph-xs text-text-soft-400">{dayStamp(t.last_message_at)}</Text>
        </View>
        {t.preview ? (
          <Text numberOfLines={2} className="text-paragraph-sm text-text-sub-600">
            {t.preview}
          </Text>
        ) : null}
        <View className="flex-row items-center gap-2">
          <StatusChip status={t.status} />
          <Text className="text-paragraph-xs text-text-soft-400">{KIND_LABEL[t.kind]}</Text>
        </View>
      </View>
      <Icon name="arrow-right-s-line" className="text-[20px] leading-[20px] text-text-soft-400" />
    </Pressable>
  );
}

/** The version this phone is running, so a bug report or an update can be matched to exactly what's in. */
function RunningVersion() {
  const v = runningVersion();
  if (!v) return null;
  const update = v.update ? ` · update ${v.update.id}${v.update.at ? `, ${dayStamp(v.update.at.toISOString())}` : ""}` : "";
  return (
    <Text selectable className="text-center text-paragraph-xs text-text-soft-400">
      You're on version {v.version}
      {v.build ? ` (${v.build})` : ""}
      {update}
    </Text>
  );
}
