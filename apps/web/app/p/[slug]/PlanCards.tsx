"use client";

// The plan page's info cards (the app's components/dibby/plan-cards.tsx, same look): When, Where
// and Who, plus the bill afterwards. One is lit in violet, the rest are plain. What they say, and
// which one's lit, comes from @dibs/shared/plan-cards. Who opens everyone in a sheet, where the
// host menus live.

import { useState, type ReactNode } from "react";
import type { PlanCardKind, PlanInfoCard } from "@dibs/shared/plan-cards";
import * as Modal from "@/components/ui/modal";

export function PlanCards({
  lit,
  rest,
  links,
  extra,
  who,
  whoTitle,
  whoSummary,
}: {
  lit: PlanInfoCard;
  rest: PlanInfoCard[];
  /** Where tapping a card goes. A card with no link (and Who with no list) isn't tappable. */
  links: Partial<Record<PlanCardKind, { href: string; external?: boolean }>>;
  /** An extra line on a card: the forecast on When, "Picked by Dibby" on Where. */
  extra?: Partial<Record<PlanCardKind, ReactNode>>;
  /** Everyone, for the sheet. Leave out when they can't see who's in. */
  who?: ReactNode;
  whoTitle: string;
  whoSummary: string;
}) {
  const [open, setOpen] = useState(false);

  const draw = (c: PlanInfoCard, on: boolean) => {
    const cls = `info-card${on ? " info-card--lit" : ""}`;
    const inner = (
      <>
        <span className="info-card__top">
          <span className="info-card__label">{c.label}</span>
          <span className={`info-card__big${c.big.length > 14 ? " info-card__big--long" : ""}`}>{c.big}</span>
        </span>
        <span className="info-card__foot">
          <span className="info-card__lines">
            {c.lines.map((l) => (
              <span key={l}>{l}</span>
            ))}
            {extra?.[c.kind]}
          </span>
          {c.metric && (
            <span className="info-card__metric">
              <span>{c.metric}</span>
              {c.arrow ? <i className="ri-arrow-right-up-line info-card__arrow" aria-hidden="true" /> : <strong>{c.num}</strong>}
            </span>
          )}
        </span>
      </>
    );
    if (c.kind === "who" && who)
      return (
        <button key={c.kind} type="button" className={cls} onClick={() => setOpen(true)}>
          {inner}
        </button>
      );
    const to = links[c.kind];
    return to ? (
      <a key={c.kind} className={cls} href={to.href} {...(to.external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {inner}
      </a>
    ) : (
      <div key={c.kind} className={cls}>
        {inner}
      </div>
    );
  };

  return (
    <div className="info-cards">
      {draw(lit, true)}
      {rest.map((c) => draw(c, false))}
      {who && (
        <Modal.Root open={open} onOpenChange={setOpen}>
          {/* Focus the sheet, not its first button: otherwise the first host menu opens looking selected. */}
          <Modal.Content
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              (e.currentTarget as HTMLElement).focus({ preventScroll: true });
            }}
          >
            <Modal.Header title={whoTitle} description={whoSummary} />
            <div className="info-cards__sheet">{who}</div>
          </Modal.Content>
        </Modal.Root>
      )}
    </div>
  );
}
