"use client";

import { useState } from "react";
import {
  FEEDBACK_KINDS,
  KIND_LABEL,
  type FeedbackKind,
} from "@dibs/shared/inbox";
import * as SegmentedControl from "@/components/ui/segmented-control";
import { Composer } from "../Composer";
import { newFeedback } from "../actions";

const PROMPT: Record<FeedbackKind, string> = {
  bug: "What happened, and what did you expect? A screenshot helps.",
  idea: "What would make plans easier?",
  other: "What's on your mind?",
};

/** Bug, idea or something else, then the message. Replies to an update skip the kind. */
export function NewFeedbackForm({
  update,
  from,
}: {
  update?: string;
  from?: string;
}) {
  const [kind, setKind] = useState<FeedbackKind>(update ? "other" : "bug");
  return (
    <Composer
      action={newFeedback}
      placeholder={update ? "Your reply" : PROMPT[kind]}
      submitLabel="Send"
      pinned
    >
      <input type="hidden" name="kind" value={kind} />
      {update && <input type="hidden" name="reply_to_update" value={update} />}
      {from && <input type="hidden" name="from" value={from} />}
      {!update && (
        <SegmentedControl.Root
          value={kind}
          onValueChange={(v) => setKind(v as FeedbackKind)}
        >
          <SegmentedControl.List aria-label="What kind?">
            {FEEDBACK_KINDS.map((k) => (
              <SegmentedControl.Trigger key={k} value={k}>
                {KIND_LABEL[k]}
              </SegmentedControl.Trigger>
            ))}
          </SegmentedControl.List>
        </SegmentedControl.Root>
      )}
    </Composer>
  );
}
