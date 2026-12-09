import { Pressable, ScrollView, Text } from "react-native";
import { CURRENCIES, currencyFor } from "@dibs/shared/currencies";
import { phoneRegion } from "@/components/dibby/pay-field";
import { cn } from "@/utils/cn";

/** The currency this phone would start with: AUD in Australia, HKD in Hong Kong… */
export const phoneCurrency = () => currencyFor(phoneRegion());

/**
 * Pick the currency for a plan's first bill (every bill after uses the same one). The phone's own
 * currency first, then the rest. Hidden once the plan has a bill.
 */
export function CurrencyChips({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const mine = phoneCurrency();
  const list = [mine, ...CURRENCIES.filter((c) => c !== mine)];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" accessibilityRole="radiogroup" accessibilityLabel="Currency">
      {list.map((c) => {
        const on = c === value;
        return (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(c)}
            className={cn("min-h-11 justify-center rounded-full border px-4 active:opacity-80", on ? "border-primary-base bg-primary-lighter" : "border-stroke-soft-200 bg-bg-white-0")}
          >
            <Text className={cn("text-label-sm", on ? "text-primary-dark" : "text-text-strong-950")}>{c}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
