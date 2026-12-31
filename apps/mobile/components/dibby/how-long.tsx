import { useState } from "react";
import { Text, View } from "react-native";
import { DURATION_PRESETS, durationLabel, endClock, minsBetween } from "@dibs/shared/duration";
import * as Button from "@/components/ui/button";
import * as LinkButton from "@/components/ui/link-button";
import * as Modal from "@/components/ui/modal";
import { BigTime } from "@/components/dibby/big-time";
import { Choice } from "@/components/dibby/flow";
import { timeLabel } from "@/lib/when-words";

/**
 * How long a plan goes for (the web's app/new/HowLong.tsx): tap a length, or pick the time it ends
 * once there's a start. Nothing's picked to begin with, and tapping again clears it.
 */
export function HowLong({ start, value, onChange }: { start: string | null; value: number | null; onChange: (mins: number | null) => void }) {
  const [exact, setExact] = useState(false);
  const own = value !== null && !(DURATION_PRESETS as readonly number[]).includes(value);
  if (exact && start)
    return (
      <View className="gap-3">
        <Text className="text-label-sm text-text-sub-600">{`Ends at${value ? ` (${durationLabel(value)})` : ""}`}</Text>
        <BigTime value={endClock(start, value ?? 120)} onChange={(t) => onChange(minsBetween(start, t))} />
        <LinkButton.Root variant="primary" className="self-start" onPress={() => setExact(false)}>
          Back to quick picks
        </LinkButton.Root>
      </View>
    );
  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap gap-2">
        {[...DURATION_PRESETS, ...(own ? [value] : [])].map((m) => (
          <Choice key={m} label={durationLabel(m)} sub={start ? `till ${timeLabel(endClock(start, m))}` : undefined} selected={value === m} onPress={() => onChange(value === m ? null : m)} />
        ))}
      </View>
      {start ? (
        <LinkButton.Root
          variant="primary"
          className="self-start"
          onPress={() => {
            if (!value) onChange(120);
            setExact(true);
          }}
        >
          Pick an end time
        </LinkButton.Root>
      ) : null}
    </View>
  );
}

/** The same in a sheet, for a plan that's already made. Saving with nothing picked takes the end time off. */
export function HowLongSheet({ open, start, initial, busy, onClose, onSave }: { open: boolean; start: string | null; initial: number | null; busy: boolean; onClose: () => void; onSave: (mins: number | null) => void }) {
  const [mins, setMins] = useState(initial);
  const [was, setWas] = useState(open);
  if (open !== was) {
    setWas(open);
    if (open) setMins(initial);
  }
  return (
    <Modal.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Modal.Content>
        <Modal.Header title="How long?" description="Optional. It goes on the plan and in everyone's calendar." />
        <Modal.Body>
          <HowLong start={start} value={mins} onChange={setMins} />
        </Modal.Body>
        <Modal.Footer>
          <Button.Root size="large" block disabled={busy || mins === initial} onPress={() => onSave(mins)}>
            {busy ? "Saving…" : "Save"}
          </Button.Root>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
}
