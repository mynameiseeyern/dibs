import { useState } from "react";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { isPayMethod } from "@dibs/shared/pay-methods";
import { KeyboardRoot, KeyboardSpacer } from "@/components/dibby/keyboard-spacer";
import { emptyPay, PayField, type PayValue } from "@/components/dibby/pay-field";
import { TopBar } from "@/components/dibby/top-bar";
import * as Button from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { savePay } from "@/lib/api";
import { useSession } from "@/lib/session";

/**
 * You > Getting paid back: the web's /account "Getting paid back". Filled in on every bill you add;
 * changing it on a bill saves it here too. Accounts only (guests' go on each bill).
 */
export default function Pay() {
  const { state, setMe } = useSession();
  const me = state.status === "signedIn" ? state.me : null;
  const saved = me?.pay && isPayMethod(me.pay.method) ? { method: me.pay.method, value: me.pay.value } : null;
  const [pay, setPay] = useState<PayValue>(saved ?? emptyPay());
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 16);
  const changed = pay.value.trim() !== (saved?.value ?? "") || (pay.value.trim() !== "" && pay.method !== saved?.method);

  async function save(clear = false) {
    setBusy(true);
    try {
      const res = await savePay(pay.method, clear ? "" : pay.value);
      if (me) setMe({ ...me, pay: res.pay });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success(clear ? "Removed" : "Saved");
      router.back();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardRoot>
      <View className="flex-1 bg-bg-white-0">
        <TopBar title="Getting paid back" />
        <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4" keyboardShouldPersistTaps="handled">
          <PayField
            pay={pay}
            setPay={setPay}
            hint="Filled in when you add a bill. Only people on that bill see it, and the app never touches the money."
          />
          {saved ? (
            <Button.Root variant="error" mode="ghost" disabled={busy} onPress={() => save(true)}>
              Remove it
            </Button.Root>
          ) : null}
        </ScrollView>
        <View className="px-4 pt-3" style={{ paddingBottom: bottom }}>
          <Button.Root size="large" block disabled={busy || !changed || !pay.value.trim()} onPress={() => save()}>
            {busy ? "Saving…" : "Save"}
          </Button.Root>
        </View>
        <KeyboardSpacer less={bottom - 12} />
      </View>
    </KeyboardRoot>
  );
}
