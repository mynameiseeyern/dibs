import { Tabs } from "expo-router";
import { TabBar } from "@/components/dibby/tab-bar";
import { useColour } from "@/lib/theme";

// Plans, Crews and You. Every other screen (a plan, making one, a crew) is pushed over these by the
// root stack, so the bar is only ever on these three. The bar is ours: components/dibby/tab-bar.tsx.
export default function TabsLayout() {
  const page = useColour("bg-weak-50");
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      // Back from a tab you opened from another (a guest's "Keep your plans") goes back to it.
      backBehavior="history"
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: page } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="crews" />
      <Tabs.Screen name="account" />
    </Tabs>
  );
}
