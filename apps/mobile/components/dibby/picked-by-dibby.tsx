import { Image, Text, View } from "react-native";
import { cn } from "@/utils/cn";

// Dibby's face, the same one as its chat avatar (chat.tsx).
const DIBBY_FACE = require("@dibs/ui/assets/logos/export/dibby-ai-member-256.png");

/**
 * Under a place Dibby put forward (a vote option, the plan's set place): "Picked by Dibby", with
 * its face. The web's `PickedByDibby` (components/Logo.tsx).
 */
export function PickedByDibby({ className, textClassName = "text-paragraph-xs" }: { className?: string; textClassName?: string }) {
  return (
    <View className={cn("flex-row flex-wrap items-center gap-1", className)} accessible accessibilityLabel="Picked by Dibby">
      <Text className={cn("text-text-sub-600", textClassName)}>Picked by</Text>
      <View className="flex-row items-center gap-1">
        <Image source={DIBBY_FACE} accessibilityIgnoresInvertColors style={{ width: 16, height: 16, borderRadius: 8 }} />
        <Text className={cn("text-text-sub-600", textClassName)}>Dibby</Text>
      </View>
    </View>
  );
}
