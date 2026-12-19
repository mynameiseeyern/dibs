"use client";

import { useOptimistic, useTransition } from "react";
import type { BringItem } from "@dibs/shared/plan-kits";
import * as Button from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

/** The bring list (ARV-153): people going call dibs on what they're bringing, and can drop it. */
export function BringList({
  items,
  canClaim,
  isHost,
  editHref,
  claim,
}: {
  items: BringItem[];
  canClaim: boolean;
  isHost: boolean;
  editHref: string;
  claim: (itemId: string, claim: boolean) => Promise<{ error?: string }>;
}) {
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(items, (list, { id, mine }: { id: string; mine: boolean }) =>
    list.map((i) => (i.id === id ? { ...i, mine, claimed_by: mine ? { id: "me", name: "You" } : null } : i))
  );
  const open = shown.filter((i) => !i.claimed_by).length;

  return (
    <div className="db-stack">
      <div className="flex items-center justify-between gap-2">
        <span className="label-md">What to bring</span>
        {shown.length > 0 && <span className="paragraph-xs muted">{open ? `${open} still up for grabs` : "All sorted"}</span>}
      </div>
      {shown.length === 0 ? (
        <p className="paragraph-sm muted">
          Nothing on the list yet.{" "}
          {isHost && (
            <a className="underline" href={editHref}>
              Add what&rsquo;s needed
            </a>
          )}
        </p>
      ) : (
        <ul className="bring-list">
          {shown.map((i) => {
            const theirs = i.claimed_by && !i.mine;
            return (
              <li key={i.id} className="bring-list__item">
                <span className="bring-list__label paragraph-sm">{i.label}</span>
                {theirs ? (
                  <span className="paragraph-xs muted">{i.claimed_by!.name}&rsquo;s bringing it</span>
                ) : canClaim ? (
                  <Button.Root
                    type="button"
                    size="small"
                    variant={i.mine ? "neutral" : "primary"}
                    mode={i.mine ? "stroke" : "lighter"}
                    disabled={pending}
                    aria-pressed={i.mine}
                    onClick={() =>
                      start(async () => {
                        setShown({ id: i.id, mine: !i.mine });
                        const r = await claim(i.id, !i.mine);
                        if (r.error) toast.error(r.error);
                        else if (!i.mine) toast.success(`Dibs on ${i.label}`);
                      })
                    }
                  >
                    {i.mine ? "You're on it · drop" : "Call dibs"}
                  </Button.Root>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {!canClaim && shown.some((i) => !i.claimed_by) && <p className="paragraph-xs muted">Say you&rsquo;re going to call dibs on something.</p>}
    </div>
  );
}
