// The dark pill at the bottom after a quick action: "Can't go to Pho night · Undo". It stays for a
// few seconds; the action only goes to the server once it's gone, so Undo never has to put
// anything back (your spot and your vote stay put until then).

import { Pressable, Text } from "react-native";
import { FadeInDown, FadeOutDown } from "react-native-reanimated";
import Reanimated from "react-native-reanimated";

export function UndoBar({ text, onUndo }: { text: string; onUndo: () => void }) {
  return (
    <Reanimated.View
      entering={FadeInDown.duration(220)}
      exiting={FadeOutDown.duration(180)}
      accessibilityLiveRegion="polite"
      className="mx-4 mb-2 flex-row items-center gap-3 self-center rounded-full bg-bg-strong-950 py-2.5 pl-4 pr-2"
    >
      <Text numberOfLines={1} className="shrink text-label-sm text-text-white-0">
        {text}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Undo" hitSlop={10} onPress={onUndo} className="rounded-full px-2.5 py-1 active:opacity-70">
        <Text className="text-label-sm text-primary-light">Undo</Text>
      </Pressable>
    </Reanimated.View>
  );
}
