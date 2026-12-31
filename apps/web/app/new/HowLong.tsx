"use client";

import { useState } from "react";
import { DURATION_PRESETS, durationLabel, endClock, minsBetween } from "@dibs/shared/duration";
import { timeLabel } from "@/components/DateTime";
import * as Button from "@/components/ui/button";
import { BigTime } from "./BigTime";
import { Chip } from "./chips";
import "./plan-flow.css";

/**
 * How long a plan goes for (the app's components/dibby/how-long.tsx): tap a length, or pick the
 * time it ends once there's a start. Nothing's picked to begin with, and tapping again clears it.
 */
export function HowLong({ start, value, onChange }: { start: string | null; value: number | null; onChange: (mins: number | null) => void }) {
  const [exact, setExact] = useState(false);
  const own = value !== null && !(DURATION_PRESETS as readonly number[]).includes(value);
  if (exact && start)
    return (
      <div className="pf-exact">
        <p className="label-sm muted">
          Ends at{value ? ` (${durationLabel(value)})` : ""}
        </p>
        <BigTime label="End time" value={endClock(start, value ?? 120)} onChange={(t) => onChange(minsBetween(start, t))} />
        <Button.Root type="button" variant="primary" mode="ghost" className="pf-link" onClick={() => setExact(false)}>
          Back to quick picks
        </Button.Root>
      </div>
    );
  return (
    <div className="pf-exact">
      <div className="pf-chips" role="group" aria-label="How long">
        {[...DURATION_PRESETS, ...(own ? [value] : [])].map((m) => (
          <Chip key={m} on={value === m} onClick={() => onChange(value === m ? null : m)}>
            {durationLabel(m)}
            {start && <span className="pf-chip__at"> till {timeLabel(endClock(start, m))}</span>}
          </Chip>
        ))}
      </div>
      {start && (
        <Button.Root
          type="button"
          variant="primary"
          mode="ghost"
          className="pf-link"
          onClick={() => {
            if (!value) onChange(120);
            setExact(true);
          }}
        >
          Pick an end time
        </Button.Root>
      )}
    </div>
  );
}

/** The same, inside a form: posts `duration_mins`, "" for none. */
export function HowLongField({ start, initial }: { start: string | null; initial: number | null }) {
  const [mins, setMins] = useState(initial);
  return (
    <>
      <input type="hidden" name="duration_mins" value={mins ?? ""} />
      <HowLong start={start} value={mins} onChange={setMins} />
    </>
  );
}
