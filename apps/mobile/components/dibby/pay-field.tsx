import { Pressable, ScrollView, Text, View } from "react-native";
import { defaultMethod, METHOD, methodsFor, regionOf, type PayMethod } from "@dibs/shared/pay-methods";
import { Icon } from "@/components/ui/icon";
import * as Input from "@/components/ui/input";
import * as Label from "@/components/ui/label";
import { cn } from "@/utils/cn";

export type PayValue = { method: PayMethod; value: string };

/** The phone's region ("AU" from "en-AU"), for putting the usual way to get paid back first. */
export function phoneRegion(): string | null {
  try {
    return regionOf(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return null;
  }
}

/** A fresh, empty value for this phone's region: PayID in Australia, FPS in Hong Kong… */
export const emptyPay = (): PayValue => ({ method: defaultMethod(phoneRegion()), value: "" });

/**
 * How people pay you back (`@dibs/shared/pay-methods`): the phone region's usual ways first as a
 * row of chips (every way is still there, scroll along), then the field for that way.
 */
export function PayField({ pay, setPay, hint = "Only people on the bill see it. The app never touches the money.", label = "How people pay you back" }: { pay: PayValue; setPay: (p: PayValue) => void; hint?: string; label?: string }) {
  const methods = methodsFor(phoneRegion());
  const info = METHOD[pay.method];
  return (
    <View className="gap-2">
      <Label.Root>{label}</Label.Root>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" accessibilityRole="radiogroup">
        {methods.map((m) => {
          const on = m === pay.method;
          return (
            <Pressable
              key={m}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => !on && setPay({ method: m, value: "" })}
              className={cn("min-h-11 justify-center rounded-full border px-4 active:opacity-80", on ? "border-primary-base bg-primary-lighter" : "border-stroke-soft-200 bg-bg-white-0")}
            >
              <Text className={cn("text-label-sm", on ? "text-primary-dark" : "text-text-strong-950")}>{METHOD[m].label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Input.Root size="large">
        <Input.Wrapper>
          <Input.Input
            value={pay.value}
            onChangeText={(value) => setPay({ ...pay, value })}
            placeholder={info.placeholder}
            accessibilityLabel={info.field}
            maxLength={120}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </Input.Wrapper>
      </Input.Root>
      <View className="flex-row items-start gap-1.5">
        <Icon name="eye-off-line" className="text-[14px] leading-[14px] text-text-soft-400" />
        <Text className="flex-1 text-paragraph-xs text-text-sub-600">{hint}</Text>
      </View>
    </View>
  );
}
