"use client";

// Reactions on updates and upvotes on feature requests, matching the app's
// (apps/mobile/components/dibby/community.tsx). Each tap shows straight away; if the server says
// no, it goes back and a toast says why.

import { useEffect, useState } from "react";
import {
  nextReaction,
  REACTION_LABEL,
  VOTABLE_LABEL,
  withReaction,
  withVote,
  type PublicRequest,
  type Reaction,
  type UpdateReactions,
} from "@dibs/shared/community";
import * as Badge from "@/components/ui/badge";
import { toast } from "@/components/ui/toast";
import { reactAction, voteAction } from "./community-actions";

const pill = (on: boolean) =>
  `inline-flex h-9 min-w-11 items-center justify-center gap-1 rounded-full border px-2.5 transition-opacity active:opacity-70 ${
    on ? "border-primary-base bg-primary-alpha-10 text-primary-dark" : "border-stroke-soft-200 bg-bg-weak-50 text-text-sub-600"
  }`;

export function ReactionBar({ updateId, reactions }: { updateId: string; reactions: UpdateReactions }) {
  const [r, setR] = useState(reactions);
  useEffect(() => setR(reactions), [reactions]);

  async function tap(emoji: Reaction) {
    const before = r;
    const to = nextReaction(r.mine, emoji);
    setR(withReaction(r, to));
    const res = await reactAction(updateId, to);
    if ("ok" in res) setR(res.ok);
    else {
      setR(before);
      toast.error("Couldn't save that", { description: res.error });
    }
  }

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Reactions">
      {r.counts.map(({ emoji, count }) => (
        <button
          key={emoji}
          type="button"
          aria-pressed={r.mine === emoji}
          aria-label={`${REACTION_LABEL[emoji]}, ${count}`}
          className={pill(r.mine === emoji)}
          onClick={() => tap(emoji)}
        >
          <span className="text-[17px] leading-none" aria-hidden="true">
            {emoji}
          </span>
          {count > 0 && <span className="label-sm">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export function RequestList({ requests }: { requests: PublicRequest[] }) {
  return (
    <ul className="db-card flex flex-col" style={{ padding: 0, overflow: "hidden" }}>
      {requests.map((r, i) => (
        <RequestRow key={r.id} request={r} first={i === 0} />
      ))}
    </ul>
  );
}

function RequestRow({ request, first }: { request: PublicRequest; first: boolean }) {
  const [r, setR] = useState(request);
  useEffect(() => setR(request), [request]);
  const label = VOTABLE_LABEL[r.status];

  async function tap() {
    const before = r;
    setR(withVote(r, !r.voted));
    const res = await voteAction(r.id, !before.voted);
    if ("ok" in res) setR(res.ok);
    else {
      setR(before);
      toast.error("Couldn't save that", { description: res.error });
    }
  }

  return (
    <li className="flex items-center gap-3 p-4" style={first ? undefined : { borderTop: "1px solid var(--stroke-soft-200)" }}>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <p className="label-md">{r.title}</p>
        {label && (
          <Badge.Root variant="lighter" color={r.status === "building" ? "information" : "feature"}>
            {label}
          </Badge.Root>
        )}
      </div>
      <button
        type="button"
        aria-pressed={r.voted}
        aria-label={`${r.voted ? "Upvoted" : "Upvote"}, ${r.votes} ${r.votes === 1 ? "vote" : "votes"}`}
        onClick={tap}
        className={`flex h-14 w-12 flex-none flex-col items-center justify-center rounded-md border transition-opacity active:opacity-70 ${
          r.voted ? "border-primary-base bg-primary-alpha-10 text-primary-dark" : "border-stroke-soft-200 bg-bg-weak-50 text-text-sub-600"
        }`}
      >
        <i className="ri-arrow-up-s-line text-[20px] leading-none" aria-hidden="true" />
        <span className="label-sm">{r.votes}</span>
      </button>
    </li>
  );
}
