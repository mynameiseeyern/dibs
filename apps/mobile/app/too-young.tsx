import { Linking, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as LinkButton from "@/components/ui/link-button";

/**
 * Where the app store's age signal says someone's under 16 (lib/age-check.ts). There's no way
 * back in: the check runs again each launch, so it opens up once Apple says they're 16.
 */
export default function TooYoung() {
  return (
    <SafeAreaView className="flex-1">
      <View className="flex-1 justify-center gap-3 p-4">
        <Text accessibilityRole="header" className="text-title-h3 text-text-strong-950">
          The app&rsquo;s for 16 and up
        </Text>
        <Text className="text-paragraph-lg text-text-sub-600">
          Your Apple Account says you&rsquo;re under 16, so you can&rsquo;t use it yet. Catch you when you&rsquo;re 16.
        </Text>
        <Text className="text-paragraph-md text-text-sub-600">
          If that&rsquo;s wrong, your age is set in your Apple Account. Already made an account here and want it gone? Email us and we&rsquo;ll delete it.
        </Text>
        <LinkButton.Root variant="gray" onPress={() => Linking.openURL("mailto:hello@dibby.social?subject=Delete%20my%20account")}>
          hello@dibby.social
        </LinkButton.Root>
      </View>
    </SafeAreaView>
  );
}
