"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { WhenRangeDetail } from "@dibs/shared/api";
import { DEFAULT_RANGE_DAYS, MAX_RANGE_DAYS, rangeEnd } from "@dibs/shared/when-range";
import * as Badge from "@/components/ui/badge";
import * as Button from "@/components/ui/button";
import * as LinkButton from "@/components/ui/link-button";
import * as SegmentedControl from "@/components/ui/segmented-control";
import { DayStrip, TimeSelect, dateLabel, sydneyToday, timeLabel } from "@/components/DateTime";
import { toast } from "@/components/ui/toast";
import { send } from "@/lib/send";
import "./when-range.css";

type Result = { error?: string };

/**
 * "Which day works?" over a date range (ARV-87). Every day's fine until crossed out; people going
 * (and hosts) tap the days they can't make. The days with the fewest out are called out, and the
 * host goes with one. Maybes and people who haven't replied read along.
 */
export function WhenRange({
  range,
  me,
  readOnly,
  isHost,
  actions,
}: {
  range: WhenRangeDetail;
  me: { id: string; display_name: string; colour: WhenRangeDetail["days"][number]["out"][number]["colour"] } | null;
  readOnly: string | null;
  isHost: boolean;
  actions: {
    cross: (day: string) => Promise<Result>;
    anyDay: () => Promise<Result>;
    go?: (day: string, time?: string | null) => Promise<Result & { label?: string }>;
    end?: () => Promise<Result>;
  };
}) {
  const [days, toggle] = useOptimistic(range.days, (state, day: string) =>
    state.map((d) =>
      d.day !== day || !me ? d : { ...d, mine: !d.mine, out: d.mine ? d.out.filter((p) => p.id !== me.id) : [...d.out, { id: me.id, name: me.display_name, colour: me.colour }] }
    )
  );
  const [, startToggle] = useTransition();
  const [busy, startBusy] = useTransition();
  const [settingDay, setSettingDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(range.plan_time);

  // Monday-first grid: blank cells before the first day so weekdays line up.
  const lead = days.length ? (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(days[0]!.weekday) + 7) % 7 : 0;
  const waiting = range.out_of - range.answered_count;

  const cross = (day: string) => {
    if (readOnly) return void toast.info(readOnly);
    startToggle(async () => {
      toggle(day);
      const res = await send(() => actions.cross(day), { retry: false, what: "that" });
      if (res?.error) toast.error(res.error);
    });
  };
  const go = (day: string, at: string | null) =>
    startBusy(async () => {
      const res = await actions.go!(day, at);
      if (res.error) return void toast.error(res.error);
      setSettingDay(null);
      toast.success(`It's on: ${res.label ?? ""}`);
    });

  return (
    <section className="db-card section when when-range" id="when" aria-labelledby="when-h">
      <div>
        <h2 id="when-h" className="label-lg">Which day works?</h2>
        <p className="paragraph-sm muted">
          {me && !readOnly && !range.answered
            ? "Cross out the days you can't make. Every day's fine until you do."
            : waiting > 0
              ? `${range.answered_count} of ${range.out_of} have answered.`
              : "Everyone's answered."}
        </p>
      </div>

      {range.best.length > 0 && (
        <ul className="when__list" aria-label="Best days so far">
          {range.best.map((b, i) => (
            <li key={b.day} className="when__row" data-best={i === 0 || undefined}>
              <div className="when__top">
                <div className="when__info">
                  <span className="label-md">{b.label}</span>
                  <span className="when__who">
                    <span className="paragraph-sm muted">{b.note}</span>
                    {i === 0 && (
                      <Badge.Root color="primary" variant="lighter">
                        <Badge.Icon as="i" className="ri-thumb-up-line" aria-hidden="true" />
                        Best so far
                      </Badge.Root>
                    )}
                  </span>
                </div>
                {isHost && actions.go && (
                  <Button.Root
                    type="button"
                    size="medium"
                    variant={i === 0 ? "primary" : "neutral"}
                    mode={i === 0 ? "lighter" : "ghost"}
                    disabled={busy}
                    aria-expanded={!range.plan_time ? settingDay === b.day : undefined}
                    onClick={() => (range.plan_time ? go(b.day, null) : setSettingDay(settingDay === b.day ? null : b.day))}
                  >
                    Go with this
                  </Button.Root>
                )}
              </div>
              {isHost && settingDay === b.day && (
                <div className="when__set">
                  <TimeSelect value={time} onChange={setTime} placeholder={`What time on ${b.label}?`} />
                  <Button.Root type="button" variant="primary" disabled={!time || busy} onClick={() => go(b.day, time)}>
                    {busy ? "Setting…" : time ? `Set ${b.label}, ${timeLabel(time)}` : "Pick a time"}
                  </Button.Root>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="when-range__grid" role="group" aria-label="Days. Tap the ones you can't make.">
        {["M", "T", "W", "T", "F", "S", "S"].map((w, i) => (
          <span key={i} className="when-range__wd paragraph-xs muted" aria-hidden="true">
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} aria-hidden="true" />
        ))}
        {days.map((d) => (
          <button
            key={d.day}
            type="button"
            className="when-range__day"
            aria-pressed={d.mine}
            disabled={!me}
            aria-label={`${d.label}${d.mine ? ", you can't make it" : ""}${d.out.length ? `, ${d.out.length} can't make it` : ""}`}
            onClick={() => cross(d.day)}
            title={d.out.length ? `Out: ${d.out.map((p) => p.name.split(" ")[0]).join(", ")}` : undefined}
          >
            <span className="when-range__date label-md">{d.date}</span>
            <span className="when-range__out paragraph-xs">{d.out.length ? `${d.out.length} out` : d.date === "1" || d === days[0] ? d.month : ""}</span>
          </button>
        ))}
      </div>

      {me && !readOnly && (
        <div className="when-range__foot">
          {range.answered ? (
            <p className="paragraph-xs muted">Got it. Tap a day to change your answer.</p>
          ) : (
            <Button.Root
              type="button"
              variant="neutral"
              mode="lighter"
              block
              disabled={busy}
              onClick={() =>
                startBusy(async () => {
                  const res = await actions.anyDay();
                  if (res.error) toast.error(res.error);
                  else toast.success("Any day works. Nice.");
                })
              }
            >
              <i className="ri-check-double-line db-icon" aria-hidden="true" />
              Any day works for me
            </Button.Root>
          )}
        </div>
      )}

      {isHost && actions.end && (
        <LinkButton.Root
          type="button"
          variant="gray"
          size="small"
          className="self-start"
          disabled={busy}
          onClick={() =>
            startBusy(async () => {
              const res = await actions.end!();
              if (res.error) toast.error(res.error);
            })
          }
        >
          Take the question down
        </LinkButton.Root>
      )}
    </section>
  );
}

/**
 * For the host, in "Which day works?" before any days are up (WhenWorks' "A date range"): ask
 * about a range instead of picking a few days. Starts on today, for two weeks.
 */
export function RangeSetup({ start }: { start: (first: string, last: string) => Promise<Result> }) {
  const [first, setFirst] = useState<string | null>(sydneyToday());
  const [weeks, setWeeks] = useState(String(DEFAULT_RANGE_DAYS / 7));
  const [busy, startBusy] = useTransition();
  const from = first ?? sydneyToday();
  const to = rangeEnd(from, Number(weeks) * 7);
  return (
    <div className="when__add">
      <DayStrip label="Starting" value={first} onChange={setFirst} />
      <SegmentedControl.Root value={weeks} onValueChange={setWeeks}>
        <SegmentedControl.List>
          {Array.from({ length: MAX_RANGE_DAYS / 7 }, (_, i) => String(i + 1)).map((w) => (
            <SegmentedControl.Trigger key={w} value={w}>
              {w === "1" ? "1 week" : `${w} weeks`}
            </SegmentedControl.Trigger>
          ))}
        </SegmentedControl.List>
      </SegmentedControl.Root>
      <Button.Root
        type="button"
        variant="neutral"
        mode="lighter"
        disabled={busy}
        onClick={() =>
          startBusy(async () => {
            const res = await start(from, to);
            if (res.error) return void toast.error(res.error);
            toast.success("Asked. The crew crosses out the days they can't make.");
          })
        }
      >
        <i className="ri-calendar-close-line db-icon" aria-hidden="true" />
        {busy ? "Asking…" : `Ask about ${dateLabel(from)} – ${dateLabel(to)}`}
      </Button.Root>
    </div>
  );
}
