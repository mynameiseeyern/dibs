// "Which day works?" in the app (ARV-21), the web's WhenWorks (apps/web/app/p/[slug]/WhenWorks.tsx):
// the host puts up to four days to the crew, people going tick the days they're free, the day
// most people can do is called out, and the host goes with it.
//
// New here (ARV-32): "Check my calendar" reads the phone's own calendar and says under each day
// whether it looks free. That stays on the phone and only this person sees it; they still tick.

import { useEffect, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import type { PlanDetail } from "@dibs/shared/api";
import { TIME_PRESETS } from "@dibs/shared/daypart";
import { fitLine, looksFree, type DayFit } from "@dibs/shared/freebusy";
import * as Button from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import * as LinkButton from "@/components/ui/link-button";
import { toast } from "@/components/ui/toast";
import { DayStrip } from "@/components/dibby/day-strip";
import { RangeSetup } from "@/components/dibby/when-range";
import * as SegmentedControl from "@/components/ui/segmented-control";
import { Monogram } from "@/components/dibby/monogram";
import { whenWorks } from "@/lib/api";
import { askCalendar, calendarAccess, readFit } from "@/lib/freebusy";
import { timeLabel } from "@/lib/when-words";
import { cn } from "@/utils/cn";

type When = NonNullable<PlanDetail["when"]>;
type Day = When["days"][number];

export function WhenWorks({ slug, detail, apply }: { slug: string; detail: PlanDetail; apply: (d: PlanDetail) => void }) {
  const { when, me } = detail;
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  /** The day a host is going with, while they pick a time for it. */
  const [setting, setSetting] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [access, setAccess] = useState<"granted" | "undetermined" | "denied" | null>(null);
  const [fits, setFits] = useState<Map<string, DayFit>>(new Map());
  /** Before any days are up, the host can ask about a date range instead (ARV-87). */
  const [kind, setKind] = useState("days");

  const days = when?.days ?? [];
  const dayKey = days.map((d) => `${d.id}:${d.slot_start ?? ""}`).join(",");

  useEffect(() => {
    calendarAccess().then(setAccess);
  }, []);

  // Read the calendar once there's access, when the days change, and when they come back to the app
  // (they might have just checked their calendar or changed a setting).
  useEffect(() => {
    if (access !== "granted" || !days.length) return;
    let live = true;
    const load = () => {
      readFit(days).then((f) => {
        if (live) setFits(f);
      });
    };
    load();
    const sub = AppState.addEventListener("change", (s) => s === "active" && load());
    return () => {
      live = false;
      sub.remove();
    };
    // `days` is a new array on every refresh; `dayKey` is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [access, dayKey]);

  if (!when || !me || me.access === "hidden") return null;
  const isHost = me.host;
  if (!days.length && !isHost) return null;

  const readOnly = me.access === "full" ? null : (me.note ?? "You can't answer this one.");
  const best = days.find((d) => d.id === when.best_id);

  async function run(key: string, body: Parameters<typeof whenWorks>[1], done?: () => void) {
    setBusy(key);
    try {
      apply(await whenWorks(slug, body));
      done?.();
      return true;
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function check() {
    if (access === "denied") return toast.info("Calendar's off for the app. Turn it on in Settings to check.");
    const ok = await askCalendar();
    setAccess(ok ? "granted" : "denied");
    if (!ok) toast.info("No worries. Tick the days you're free yourself.");
  }

  // Nothing up yet: the host's way in.
  if (!days.length && !adding) {
    return (
      <Button.Root variant="neutral" mode="lighter" block onPress={() => setAdding(true)}>
        <Button.Icon name="calendar-schedule-line" />
        Not sure which day? Ask the crew
      </Button.Root>
    );
  }

  const asRange = !days.length && kind === "range";
  const summary = asRange
    ? "Put up a date range. The crew crosses out the days they can't make."
    : !days.length
    ? "Add a few days. The crew ticks the ones they're free."
    : best
      ? `${best.short} suits the most people so far: ${best.free.length} of ${when.out_of} going.`
      : isHost
        ? "Waiting on the crew to tick the days they're free."
        : "Tick the days you're free.";

  return (
    <View className="gap-3">
      <View className="gap-1">
        <Text accessibilityRole="header" className="text-title-h5 text-text-strong-950">
          Which day works?
        </Text>
        <Text className="text-paragraph-sm text-text-sub-600">{summary}</Text>
      </View>

      {days.length > 0 && access !== null && access !== "granted" ? (
        <LinkButton.Root variant="primary" className="self-start" onPress={check}>
          <LinkButton.Icon name="calendar-check-line" />
          Check my calendar
        </LinkButton.Root>
      ) : null}

      {days.map((d) => (
        <DayRow
          key={d.id}
          d={d}
          best={d.id === when.best_id}
          fit={fits.get(d.id) ?? null}
          isHost={isHost}
          busy={busy}
          setting={setting === d.id}
          time={time}
          onTick={() => {
            if (readOnly) return toast.info(readOnly);
            Haptics.selectionAsync();
            run(`free:${d.id}`, { action: "free", id: d.id });
          }}
          onGo={() => {
            // A day needs a time. Keep the plan's, or pick one right here.
            if (d.whole_day && !when.plan_time) {
              setTime(null);
              return setSetting(setting === d.id ? null : d.id);
            }
            run(`go:${d.id}`, { action: "go", id: d.id }, () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
          }}
          onPickTime={setTime}
          onSet={() => run(`go:${d.id}`, { action: "go", id: d.id, time }, () => (setSetting(null), Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)))}
          onRemove={() => run(`remove:${d.id}`, { action: "remove", id: d.id })}
        />
      ))}

      {isHost && !days.length ? (
        <SegmentedControl.Root value={kind} onValueChange={setKind}>
          <SegmentedControl.List accessibilityLabel="How to ask">
            <SegmentedControl.Trigger value="days">A few days</SegmentedControl.Trigger>
            <SegmentedControl.Trigger value="range">A date range</SegmentedControl.Trigger>
          </SegmentedControl.List>
        </SegmentedControl.Root>
      ) : null}

      {asRange ? <RangeSetup slug={slug} apply={apply} /> : null}

      {isHost && days.length < when.max && !asRange ? (
        adding || days.length === 0 ? (
          <View className="gap-3 rounded-lg border border-stroke-soft-200 bg-bg-white-0 p-4">
            <DayStrip value={day} onChange={setDay} label="Day to put up" />
            <View className="flex-row gap-2">
              <Button.Root
                className="flex-1"
                disabled={!day || busy === "add"}
                onPress={() =>
                  run("add", { action: "add", day: day! }, () => {
                    setDay(null);
                    toast.success("Day added. The crew can tick it now.");
                  })
                }
              >
                {busy === "add" ? "Adding…" : "Add day"}
              </Button.Root>
              {days.length > 0 ? (
                <Button.Root variant="neutral" mode="ghost" onPress={() => (setAdding(false), setDay(null))}>
                  Done
                </Button.Root>
              ) : null}
            </View>
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setAdding(true)} className="min-h-11 flex-row items-center gap-2 active:opacity-70">
            <Icon name="add-line" className="text-[20px] leading-[20px] text-primary-dark" />
            <Text className="text-label-md text-primary-dark">Add another day</Text>
          </Pressable>
        )
      ) : null}
    </View>
  );
}

function DayRow({
  d,
  best,
  fit,
  isHost,
  busy,
  setting,
  time,
  onTick,
  onGo,
  onPickTime,
  onSet,
  onRemove,
}: {
  d: Day;
  best: boolean;
  fit: DayFit | null;
  isHost: boolean;
  busy: string | null;
  setting: boolean;
  time: string | null;
  onTick: () => void;
  onGo: () => void;
  onPickTime: (t: string | null) => void;
  onSet: () => void;
  onRemove: () => void;
}) {
  const shown = d.free.slice(0, 4);
  const working = busy !== null;
  return (
    <View className={cn("gap-3 rounded-lg border bg-bg-white-0 p-4", best ? "border-primary-base" : "border-stroke-soft-200")}>
      <View className="flex-row items-center gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-label-md text-text-strong-950">{d.label}</Text>
          <View className="flex-row flex-wrap items-center gap-2">
            {shown.length ? (
              <View className="flex-row">
                {shown.map((p, i) => (
                  <Monogram key={p.id} name={p.name} colour={p.colour} className={i ? "-ml-2" : undefined} />
                ))}
              </View>
            ) : null}
            <Text className="text-paragraph-sm text-text-sub-600">{d.free.length ? `${d.free.length} free` : "Nobody yet"}</Text>
            {best ? (
              <View className="flex-row items-center gap-1 rounded-full bg-primary-lighter px-2 py-0.5">
                <Icon name="thumb-up-line" className="text-[14px] leading-[14px] text-primary-dark" />
                <Text className="text-label-xs text-primary-dark">Best so far</Text>
              </View>
            ) : null}
          </View>
        </View>
        <Button.Root
          size="medium"
          variant={d.mine ? "primary" : "neutral"}
          mode={d.mine ? "filled" : "lighter"}
          disabled={busy === `free:${d.id}`}
          accessibilityState={{ selected: d.mine }}
          accessibilityLabel={`${d.mine ? "You're free" : "I'm free"} ${d.label}`}
          onPress={onTick}
        >
          <Button.Icon name={d.mine ? "check-line" : "add-line"} />
          {d.mine ? "Free" : "I'm free"}
        </Button.Root>
      </View>

      {/* Only this person sees this: it's read from their phone and never leaves it. */}
      {fit ? (
        <View className="flex-row items-center gap-1.5">
          <Icon name={looksFree(fit) ? "calendar-check-line" : "calendar-event-line"} className={cn("text-[16px] leading-[16px]", looksFree(fit) ? "text-success-dark" : "text-warning-dark")} />
          <Text className="flex-1 text-paragraph-sm text-text-sub-600">{fitLine(fit)}</Text>
        </View>
      ) : null}

      {isHost ? (
        <View className="flex-row items-center gap-2">
          <Button.Root size="small" variant={best ? "primary" : "neutral"} mode={best ? "lighter" : "ghost"} disabled={working} onPress={onGo}>
            Go with this
          </Button.Root>
          <View className="flex-1" />
          <Button.Root size="small" variant="neutral" mode="ghost" iconOnly disabled={working} accessibilityLabel={`Take ${d.label} off`} onPress={onRemove}>
            <Button.Icon name="close-line" />
          </Button.Root>
        </View>
      ) : null}

      {isHost && setting ? (
        <View className="gap-3">
          <Text className="text-label-sm text-text-strong-950">What time on {d.short}?</Text>
          <View className="flex-row flex-wrap gap-2">
            {TIME_PRESETS.map((t) => (
              <Pressable
                key={t.at}
                accessibilityRole="button"
                accessibilityState={{ selected: time === t.at }}
                onPress={() => onPickTime(time === t.at ? null : t.at)}
                className={cn(
                  "min-h-11 justify-center rounded-lg border px-3 active:opacity-70",
                  time === t.at ? "border-primary-base bg-primary-lighter" : "border-stroke-soft-200 bg-bg-white-0",
                )}
              >
                <Text className={cn("text-label-sm", time === t.at ? "text-primary-dark" : "text-text-strong-950")}>{t.label}</Text>
                <Text className="text-paragraph-xs text-text-sub-600">{timeLabel(t.at)}</Text>
              </Pressable>
            ))}
          </View>
          <Button.Root block disabled={!time || working} onPress={onSet}>
            {busy === `go:${d.id}` ? "Setting…" : time ? `Set ${d.short}, ${timeLabel(time)}` : "Pick a time"}
          </Button.Root>
        </View>
      ) : null}
    </View>
  );
}
