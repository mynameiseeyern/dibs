// The pinned row on My plans (P-ARV-4): Updates and announcements, with a dot when there's an update
// you haven't read or a reply you haven't seen. Accounts only.

import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import {
  whatsNewToShow,
  type InboxResponse,
  type InboxUpdate,
} from "@dibs/shared/inbox";
import { Icon } from "@/components/ui/icon";
import { getInbox, INBOX_NAME } from "@/lib/inbox";
import { markWhatsNewSeen, seenWhatsNew } from "@/lib/whats-new";
import { WhatsNew } from "@/components/dibby/whats-new";

export function InboxRow() {
  const [inbox, setInbox] = useState<InboxResponse | null>(null);
  // What's new: the newest update, once per phone, as a sheet over My plans.
  const [fresh, setFresh] = useState<InboxUpdate | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      getInbox()
        .then(async (got) => {
          if (!live) return;
          setInbox(got);
          const show = whatsNewToShow(got.updates, await seenWhatsNew());
          if (live && show) setFresh(show);
        })
        .catch(() => {});
      return () => {
        live = false;
      };
    }, []),
  );
  const closeFresh = () => {
    if (fresh) markWhatsNewSeen(fresh.id);
    setFresh(null);
  };
  const unread = inbox?.unread ?? 0;
  const reply = inbox?.threads.find((t) => t.unread);
  const update = inbox?.updates.find((u) => u.unread);
  const line = reply
    ? `New reply: ${reply.title}`
    : update
      ? update.title
      : "Tell me what's broken, or what you'd love next";
  return (
    <>
      {fresh ? <WhatsNew update={fresh} onClose={closeFresh} /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${INBOX_NAME}${unread ? `, ${unread} new` : ""}`}
        onPress={() => router.push("/inbox")}
        className="flex-row items-center gap-3 rounded-lg border border-stroke-soft-200 bg-bg-white-0 p-3 active:opacity-80"
      >
        <View className="size-10 items-center justify-center rounded-full bg-primary-lighter">
          <Icon
            name="megaphone-line"
            className="text-[20px] leading-[20px] text-primary-dark"
          />
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="text-label-md text-text-strong-950">
            {INBOX_NAME}
          </Text>
          <Text
            numberOfLines={1}
            className="text-paragraph-sm text-text-sub-600"
          >
            {line}
          </Text>
        </View>
        {unread ? (
          <View className="min-w-5 items-center rounded-full bg-primary-base px-1.5 py-0.5">
            <Text className="text-label-xs text-static-white">{unread}</Text>
          </View>
        ) : (
          <Icon
            name="arrow-right-s-line"
            className="text-[20px] leading-[20px] text-text-soft-400"
          />
        )}
      </Pressable>
    </>
  );
}
