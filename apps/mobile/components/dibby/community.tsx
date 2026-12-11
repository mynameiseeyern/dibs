// Reactions on updates and upvotes on feature requests, like Up's in-app posts.
// Rules and shapes are in @dibs/shared/community. Each tap shows straight away and the server
// answer replaces it; if the server says no, it goes back and a toast says so.

import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import {
  nextReaction,
  REACTION_LABEL,
  VOTABLE_LABEL,
  withReaction,
  withVote,
  type PublicRequest,
  type UpdateReactions,
} from "@dibs/shared/community";
import * as Badge from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast";
import { reactToUpdate, voteOnRequest } from "@/lib/inbox";
import { cn } from "@/utils/cn";

/** The five emoji under an update, each with its count. Tap one to react; tap yours again to take it off. */
export function ReactionBar({ updateId, reactions }: { updateId: string; reactions: UpdateReactions }) {
  const [r, setR] = useState(reactions);
  useEffect(() => setR(reactions), [reactions]);

  async function tap(emoji: UpdateReactions["counts"][number]["emoji"]) {
    const before = r;
    const to = nextReaction(r.mine, emoji);
    setR(withReaction(r, to));
    Haptics.selectionAsync();
    try {
      setR((await reactToUpdate(updateId, to)).reactions);
    } catch (e) {
      setR(before);
      toast.error("Couldn't save that", { description: (e as Error).message });
    }
  }

  return (
    <View className="flex-row flex-wrap gap-2" accessibilityLabel="Reactions">
      {r.counts.map(({ emoji, count }) => {
        const mine = r.mine === emoji;
        return (
          <Pressable
            key={emoji}
            accessibilityRole="button"
            accessibilityState={{ selected: mine }}
            accessibilityLabel={`${REACTION_LABEL[emoji]}, ${count}`}
            accessibilityHint={mine ? "Takes your reaction off" : "Reacts with this"}
            hitSlop={4}
            onPress={() => tap(emoji)}
            className={cn(
              "h-9 min-w-11 flex-row items-center justify-center gap-1 rounded-full border px-2.5 active:opacity-70",
              mine ? "border-primary-base bg-primary-alpha-10" : "border-stroke-soft-200 bg-bg-weak-50",
            )}
          >
            <Text className="text-[17px] leading-[22px]">{emoji}</Text>
            {count ? <Text className={cn("text-label-sm", mine ? "text-primary-dark" : "text-text-sub-600")}>{count}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Feature requests up for votes, most votes first. One upvote each, tap again to take it back. */
export function RequestList({ requests }: { requests: PublicRequest[] }) {
  return (
    <View className="overflow-hidden rounded-lg border border-stroke-soft-200 bg-bg-white-0">
      {requests.map((r, i) => (
        <RequestRow key={r.id} request={r} first={i === 0} />
      ))}
    </View>
  );
}

function RequestRow({ request, first }: { request: PublicRequest; first: boolean }) {
  const [r, setR] = useState(request);
  useEffect(() => setR(request), [request]);
  const label = VOTABLE_LABEL[r.status];

  async function tap() {
    const before = r;
    setR(withVote(r, !r.voted));
    Haptics.selectionAsync();
    try {
      setR((await voteOnRequest(r.id, !before.voted)).request);
    } catch (e) {
      setR(before);
      toast.error("Couldn't save that", { description: (e as Error).message });
    }
  }

  return (
    <View className={cn("flex-row items-center gap-3 p-4", !first && "border-t border-stroke-soft-200")}>
      <View className="flex-1 gap-1.5">
        <Text className="text-label-md text-text-strong-950">{r.title}</Text>
        {label ? (
          <View className="flex-row">
            <Badge.Root size="medium" variant="lighter" color={r.status === "building" ? "information" : "feature"}>
              {label}
            </Badge.Root>
          </View>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: r.voted }}
        accessibilityLabel={`${r.voted ? "Upvoted" : "Upvote"}, ${r.votes} ${r.votes === 1 ? "vote" : "votes"}`}
        onPress={tap}
        className={cn(
          "h-14 w-12 items-center justify-center rounded-md border active:opacity-70",
          r.voted ? "border-primary-base bg-primary-alpha-10" : "border-stroke-soft-200 bg-bg-weak-50",
        )}
      >
        <Icon name="arrow-up-s-line" className={cn("text-[20px] leading-[20px]", r.voted ? "text-primary-dark" : "text-text-sub-600")} />
        <Text className={cn("text-label-sm", r.voted ? "text-primary-dark" : "text-text-sub-600")}>{r.votes}</Text>
      </Pressable>
    </View>
  );
}
