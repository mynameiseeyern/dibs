// "Which day works?" over a date range in the app (ARV-87), the web's WhenRange
// (apps/web/app/p/[slug]/WhenRange.tsx): every day's fine until crossed out; people going (and
// hosts) tap the days they can't make; the days with the fewest out are called out, and the host
// goes with one. "Check my calendar" marks busy days on this phone only; it never crosses anything out.

import { useEffect, useMemo, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import type { PlanDetail } from "@dibs/shared/api";
import { TIME_PRESETS } from "@dibs/shared/daypart";
import { looksFree, type DayFit } from "@dibs/shared/freebusy";
import { DEFAULT_RANGE_DAYS, MAX_RANGE_DAYS, rangeEnd } from "@dibs/shared/when-range";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as LinkButton from "@/components/ui/link-button";
import * as SegmentedControl from "@/components/ui/segmented-control";
import { toast } from "@/components/ui/toast";
import { DayStrip } from "@/components/dibby/day-strip";
import { call } from "@/lib/api";
import { sydneyToday } from "@/lib/dates";
import { askCalendar, calendarAccess, readFit } from "@/lib/freebusy";
import { dateLabel, timeLabel } from "@/lib/when-words";
import { cn } from "@/utils/cn";

type RangeBody =
  | { action: "range"; first: string; last: string }
  | { action: "cross"; day: string }
  | { action: "any_day" }
  | { action: "go_day"; day: string; time?: string | null }
  | { action: "end_range" };

const whenRange = (slug: string, body: RangeBody) => call<PlanDetail>(`/api/v1/plans/${encodeURIComponent(slug)}/when`, { method: "POST", body });
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function WhenRange({ slug, detail, apply }: { slug: string; detail: PlanDetail; apply: (d: PlanDetail) => void }) {
  const range = detail.when_range;
  const { me } = detail;
  const [busy, setBusy] = useState<string | null>(null);
  const [setting, setSetting] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [access, setAccess] = useState<"granted" | "undetermined" | "denied" | null>(null);
  const [fits, setFits] = useState<Map<string, DayFit>>(new Map());
  const days = range?.days ?? [];
  const dayKey = days.map((d) => `${d.day}:${d.slot_start ?? ""}`).join(",");
  const forCalendar = useMemo(() => days.map((d) => ({ ...d, id: d.day })), [dayKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    calendarAccess().then(setAccess);
  }, []);
  useEffect(() => {
    if (access !== "granted" || !forCalendar.length) return;
    let live = true;
    const load = () => readFit(forCalendar).then((f) => live && setFits(f));
    load();
    const sub = AppState.addEventListener("change", (s) => s === "active" && load());
    return () => {
      live = false;
      sub.remove();
    };
  }, [access, forCalendar]);

  if (!range || !me || me.access === "hidden") return null;
  const isHost = me.host;
  const readOnly = me.access === "full" ? null : (me.note ?? "You can't answer this one.");
  const waiting = range.out_of - range.answered_count;
  const lead = days.length ? WEEKDAYS.indexOf(days[0]!.weekday) : 0;

  async function run(key: string, body: RangeBody, done?: () => void) {
    setBusy(key);
    try {
      apply(await whenRange(slug, body));
      done?.();
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function check() {
    if (access === "denied") return toast.info("Calendar's off for the app. Turn it on in Settings to check.");
    const ok = await askCalendar();
    setAccess(ok ? "granted" : "denied");
    if (!ok) toast.info("No worries. Cross out the days yourself.");
  }

  return (
    <View className="gap-3">
      <View className="gap-1">
        <Text accessibilityRole="header" className="text-title-h5 text-text-strong-950">
          Which day works?
        </Text>
        <Text className="text-paragraph-sm text-text-sub-600">
          {!readOnly && !range.answered
            ? "Cross out the days you can't make. Every day's fine until you do."
            : waiting > 0
              ? `${range.answered_count} of ${range.out_of} have answered.`
              : "Everyone's answered."}
        </Text>
      </View>

      {range.best.map((b, i) => (
        <View key={b.day} className={cn("gap-3 rounded-lg border bg-bg-white-0 p-4", i === 0 ? "border-primary-base" : "border-stroke-soft-200")}>
          <View className="flex-row items-center gap-3">
            <View className="flex-1 gap-1">
              <Text className="text-label-md text-text-strong-950">{b.label}</Text>
              <View className="flex-row flex-wrap items-center gap-2">
                <Text className="text-paragraph-sm text-text-sub-600">{b.note}</Text>
                {i === 0 ? (
                  <View className="flex-row items-center gap-1 rounded-full bg-primary-lighter px-2 py-0.5">
                    <Icon name="thumb-up-line" className="text-[14px] leading-[14px] text-primary-dark" />
                    <Text className="text-label-xs text-primary-dark">Best so far</Text>
                  </View>
                ) : null}
              </View>
            </View>
            {isHost ? (
              <Button.Root
                size="small"
                variant={i === 0 ? "primary" : "neutral"}
                mode={i === 0 ? "lighter" : "ghost"}
                disabled={busy !== null}
                onPress={() => {
                  // A day needs a time. Keep the plan's, or pick one right here.
                  if (!range.plan_time) {
                    setTime(null);
                    return setSetting(setting === b.day ? null : b.day);
                  }
                  run(`go:${b.day}`, { action: "go_day", day: b.day }, () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
                }}
              >
                Go with this
              </Button.Root>
            ) : null}
          </View>
          {isHost && setting === b.day ? (
            <View className="gap-3">
              <Text className="text-label-sm text-text-strong-950">What time on {b.label}?</Text>
              <View className="flex-row flex-wrap gap-2">
                {TIME_PRESETS.map((t) => (
                  <Pressable
                    key={t.at}
                    accessibilityRole="button"
                    accessibilityState={{ selected: time === t.at }}
                    onPress={() => setTime(time === t.at ? null : t.at)}
                    className={cn("min-h-11 justify-center rounded-lg border px-3 active:opacity-70", time === t.at ? "border-primary-base bg-primary-lighter" : "border-stroke-soft-200 bg-bg-white-0")}
                  >
                    <Text className={cn("text-label-sm", time === t.at ? "text-primary-dark" : "text-text-strong-950")}>{t.label}</Text>
                    <Text className="text-paragraph-xs text-text-sub-600">{timeLabel(t.at)}</Text>
                  </Pressable>
                ))}
              </View>
              <Button.Root
                block
                disabled={!time || busy !== null}
                onPress={() => run(`go:${b.day}`, { action: "go_day", day: b.day, time }, () => (setSetting(null), Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)))}
              >
                {busy === `go:${b.day}` ? "Setting…" : time ? `Set ${b.label}, ${timeLabel(time)}` : "Pick a time"}
              </Button.Root>
            </View>
          ) : null}
        </View>
      ))}

      {access !== null && access !== "granted" ? (
        <LinkButton.Root variant="primary" className="self-start" onPress={check}>
          <LinkButton.Icon name="calendar-check-line" />
          Check my calendar
        </LinkButton.Root>
      ) : null}

      <View accessibilityLabel="Days. Tap the ones you can't make." className="flex-row flex-wrap">
        {WEEKDAYS.map((w) => (
          <View key={w} className="w-[14.28%] items-center pb-1">
            <Text className="text-paragraph-xs text-text-sub-600">{w[0]}</Text>
          </View>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <View key={`lead-${i}`} className="w-[14.28%]" />
        ))}
        {days.map((d, i) => {
          const fit = fits.get(d.day);
          const busyDay = fit ? !looksFree(fit) : false;
          return (
            <View key={d.day} className="w-[14.28%] p-0.5">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: d.mine }}
                accessibilityLabel={`${d.label}${d.mine ? ", you can't make it" : ""}${d.out.length ? `, ${d.out.length} can't make it` : ""}${busyDay ? ", busy in your calendar" : ""}`}
                onPress={() => {
                  if (readOnly) return toast.info(readOnly);
                  Haptics.selectionAsync();
                  run(`cross:${d.day}`, { action: "cross", day: d.day });
                }}
                className={cn("min-h-[52px] items-center justify-center gap-0.5 rounded-lg active:opacity-70", d.mine ? "bg-error-lighter" : "bg-bg-weak-50")}
              >
                <Text className={cn("text-label-md", d.mine ? "text-error-dark line-through" : "text-text-strong-950")}>{d.date}</Text>
                <Text className={cn("text-paragraph-xs", d.mine ? "text-error-dark" : busyDay ? "text-warning-dark" : "text-text-sub-600")}>
                  {d.out.length ? `${d.out.length} out` : busyDay ? "busy" : i === 0 || d.date === "1" ? d.month : " "}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      {fits.size ? <Text className="text-paragraph-xs text-text-sub-600">&ldquo;Busy&rdquo; is from your calendar, on this phone only. It never crosses anything out for you.</Text> : null}

      {!readOnly ? (
        range.answered ? (
          <Text className="text-paragraph-xs text-text-sub-600">Got it. Tap a day to change your answer.</Text>
        ) : (
          <Button.Root variant="neutral" mode="lighter" block disabled={busy !== null} onPress={() => run("any", { action: "any_day" }, () => toast.success("Any day works. Nice."))}>
            <Button.Icon name="check-double-line" />
            Any day works for me
          </Button.Root>
        )
      ) : null}

      {isHost ? (
        <LinkButton.Root className="self-start" disabled={busy !== null} onPress={() => run("end", { action: "end_range" })}>
          Take the question down
        </LinkButton.Root>
      ) : null}
    </View>
  );
}

/** For the host, in "Which day works?" before any days are up: ask about a date range instead. */
export function RangeSetup({ slug, apply }: { slug: string; apply: (d: PlanDetail) => void }) {
  const [first, setFirst] = useState<string | null>(sydneyToday());
  const [weeks, setWeeks] = useState(String(DEFAULT_RANGE_DAYS / 7));
  const [busy, setBusy] = useState(false);
  const from = first ?? sydneyToday();
  const to = rangeEnd(from, Number(weeks) * 7);
  return (
    <View className="gap-3 rounded-lg border border-stroke-soft-200 bg-bg-white-0 p-4">
      <DayStrip value={first} onChange={setFirst} label="Starting" />
      <SegmentedControl.Root value={weeks} onValueChange={setWeeks}>
        <SegmentedControl.List accessibilityLabel="How long">
          {Array.from({ length: MAX_RANGE_DAYS / 7 }, (_, i) => String(i + 1)).map((w) => (
            <SegmentedControl.Trigger key={w} value={w}>
              {w === "1" ? "1 week" : `${w} weeks`}
            </SegmentedControl.Trigger>
          ))}
        </SegmentedControl.List>
      </SegmentedControl.Root>
      <Button.Root
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          try {
            apply(await whenRange(slug, { action: "range", first: from, last: to }));
            toast.success("Asked. The crew crosses out the days they can't make.");
          } catch (e) {
            toast.error((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Asking…" : `Ask about ${dateLabel(from)} – ${dateLabel(to)}`}
      </Button.Root>
    </View>
  );
}

