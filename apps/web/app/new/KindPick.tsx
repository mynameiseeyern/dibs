"use client";

import { useState } from "react";
import { CATEGORY_MAX, PLAN_CATEGORIES, categoryIcon, cleanCategory } from "@dibs/shared/plans";
import * as Button from "@/components/ui/button";
import * as Input from "@/components/ui/input";
import { Chip } from "./chips";

/**
 * "What kind of plan?" on the first screen of making one, like the app's: the presets, ones they've
 * made up before, then "Your own" to type one. Tap again to clear it.
 */
export function KindPick({ saved, value, onChange }: { saved: readonly string[]; value: string | null; onChange: (v: string | null) => void }) {
  const [typing, setTyping] = useState(false);
  const [own, setOwn] = useState("");
  const items: string[] = PLAN_CATEGORIES.map((c) => c.label);
  for (const label of [...saved, ...(value ? [value] : [])]) if (!items.some((i) => i.toLowerCase() === label.toLowerCase())) items.push(label);
  const save = () => {
    const c = cleanCategory(own);
    if (c) onChange(items.find((i) => i.toLowerCase() === c.toLowerCase()) ?? c);
    setTyping(false);
    setOwn("");
  };

  return (
    <div>
      <p className="label-sm muted pf-chiplabel" id="pf-kind">
        What kind of plan?
      </p>
      <div className="pf-chips" role="group" aria-labelledby="pf-kind">
        {items.map((label) => (
          <Chip
            key={label}
            on={value === label}
            onClick={() => {
              onChange(value === label ? null : label);
              setTyping(false);
            }}
          >
            <i className={`${categoryIcon(label)} db-icon`} aria-hidden="true" />
            {label}
          </Chip>
        ))}
        {!typing && (
          <Chip on={false} onClick={() => setTyping(true)}>
            <i className="ri-add-line db-icon" aria-hidden="true" />
            Your own
          </Chip>
        )}
      </div>
      {typing && (
        <div className="pf-own">
          <Input.Root>
            <Input.Wrapper>
              <Input.Input
                autoFocus
                aria-label="Your own kind of plan"
                placeholder="Like “Pottery” or “Gig”"
                value={own}
                maxLength={CATEGORY_MAX}
                autoComplete="off"
                enterKeyHint="done"
                onChange={(e) => setOwn(e.target.value)}
                onKeyDown={(e) => {
                  // Enter adds it; without this the flow's own Enter would move on.
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  e.stopPropagation();
                  save();
                }}
              />
            </Input.Wrapper>
          </Input.Root>
          <Button.Root type="button" variant="primary" mode="lighter" onClick={save}>
            Add
          </Button.Root>
        </div>
      )}
    </div>
  );
}
