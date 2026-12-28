import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import type { PlanDetail } from "@dibs/shared/api";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/utils/cn";

/**
 * On the plan screen: wrap-up for hosts, and bills for people who came (the web's "Wrap it up"
 * and "Square up"). Hidden on servers from before bills came to the app.
 */
export function BillsEntry({ slug, detail, onCard = false }: { slug: string; detail: PlanDetail; /** The Bill card is up, so skip the row that says the same. */ onCard?: boolean }) {
  const b = detail.bills;
  if (!b) return null;
  const rows: { key: string; icon: "receipt-line" | "user-add-line" | "wallet-3-line"; title: string; line: string; href: string; strong: boolean }[] = [];
  if (b.wrap === "ready" || b.wrap === "early")
    rows.push({
      key: "wrap",
      icon: "user-add-line",
      title: b.wrap === "ready" ? "Wrap it up: who came?" : "Wrap it up early",
      line: b.wrap === "ready" ? "Tick who came. Then bills, if anyone paid for something." : "It hasn't started yet. Wrapping up now ends it early.",
      href: `/p/${slug}/wrap`,
      strong: b.wrap === "ready",
    });
  if (b.open && !onCard)
    rows.push({ key: "bills", icon: "wallet-3-line", title: "Bills", line: b.line ?? "See who's square.", href: `/p/${slug}/bills`, strong: Boolean(b.line && !b.line.startsWith("Paid for")) });
  if (!rows.length) return null;
  return (
    <View className="gap-2">
      {rows.map((r) => (
        <Pressable
          key={r.key}
          accessibilityRole="button"
          onPress={() => router.push(r.href as never)}
          className={cn("min-h-14 flex-row items-center gap-3 rounded-lg border p-4 active:opacity-80", r.strong ? "border-primary-base bg-primary-lighter" : "border-stroke-soft-200 bg-bg-white-0")}
        >
          <Icon name={r.icon} className={cn("text-[22px] leading-[22px]", r.strong ? "text-primary-dark" : "text-text-sub-600")} />
          <View className="flex-1 gap-0.5">
            <Text className={cn("text-label-md", r.strong ? "text-primary-dark" : "text-text-strong-950")}>{r.title}</Text>
            <Text className="text-paragraph-sm text-text-sub-600">{r.line}</Text>
          </View>
          <Icon name="arrow-right-s-line" className="text-[20px] leading-[20px] text-text-soft-400" />
        </Pressable>
      ))}
    </View>
  );
}
