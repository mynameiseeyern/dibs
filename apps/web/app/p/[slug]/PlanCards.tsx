"use client";

// The plan page's info cards (the app's components/dibby/plan-cards.tsx, same look): When, Where
// and Who, plus the bill afterwards. One is lit, on its painted scene (PlanScene.tsx; the bill is
// plain violet), the rest are plain. What they say, and
// which one's lit, comes from @dibs/shared/plan-cards. Who opens everyone in a sheet, where the
// host menus live.

import { useState, type ReactNode } from "react";
import { goesSmaller, spots, type PlanCardKind, type PlanInfoCard } from "@dibs/shared/plan-cards";
import type { PlanScene as Scene } from "@dibs/shared/scenes";
import { PlanScene, sceneColours } from "./PlanScene";
import type { MonogramColour } from "@dibs/shared/types";
import { MonogramStack } from "@/components/Monogram";
import * as Modal from "@/components/ui/modal";

export function PlanCards({
  lit,
  rest,
  scene,
  links,
  extra,
  faces,
  who,
  whoTitle,
  whoSummary,
}: {
  lit: PlanInfoCard;
  rest: PlanInfoCard[];
  /** What's painted behind the lit card. */
  scene: Scene;
  /** Where tapping a card goes. A card with no link (and Who with no list) isn't tappable. */
  links: Partial<Record<PlanCardKind, { href: string; external?: boolean }>>;
  /** An extra line on a card: the forecast on When, "Picked by Dibby" on Where. */
  extra?: Partial<Record<PlanCardKind, ReactNode>>;
  /** Who's in, for the row of faces on Who. Empty when they can't see. */
  faces: { id: string; display_name: string; colour: MonogramColour }[];
  /** Everyone, for the sheet. Leave out when they can't see who's in. */
  who?: ReactNode;
  whoTitle: string;
  whoSummary: string;
}) {
  const [open, setOpen] = useState(false);

  const draw = (c: PlanInfoCard, on: boolean) => {
    const painted = on && c.kind !== "bill";
    const cls = `info-card${painted ? " info-card--scene" : on ? " info-card--lit" : ""}`;
    // "3 of 5" is wide, so a place's name next to it goes down a size too.
    const tight = (c.num?.length ?? 0) > 3 && c.big.length > 8;
    const style = painted ? sceneColours(scene) : undefined;
    const inner = painted ? (
      <>
        <PlanScene scene={scene} pop />
        <span className="info-card__words">
          <span className="info-card__top">
            <span className="info-card__label">{c.label}</span>
            <span className={`info-card__big${tight || goesSmaller(c) ? " info-card__big--long" : ""}`}>{c.big}</span>
            <span className="info-card__lines">
              {c.short.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </span>
          </span>
          {(c.metric || extra?.[c.kind]) && (
            <span className="info-card__metric">
              {c.metric && <span>{c.metric}</span>}
              {c.num && <strong className={c.num.length > 3 ? "info-card__num--long" : undefined}>{c.num}</strong>}
              {extra?.[c.kind]}
            </span>
          )}
        </span>
      </>
    ) : c.kind === "who" && faces.length > 0 ? (
      <>
        <span className="info-card__top">
          <span className="info-card__label">{c.label}</span>
          <span className="info-card__big">{c.big}</span>
          {spots(c) && <span className="info-card__lines">{spots(c)}</span>}
        </span>
        <span>
          <span className="sr-only">{c.lines.join(", ")}</span>
          <MonogramStack people={faces} max={faces.length > 4 ? 3 : 4} />
        </span>
      </>
    ) : (
      <>
        <span className="info-card__top">
          <span className="info-card__label">{c.label}</span>
          <span className={`info-card__big${goesSmaller(c) ? " info-card__big--long" : ""}`}>{c.big}</span>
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
        <button key={c.kind} type="button" className={cls} style={style} onClick={() => setOpen(true)}>
          {inner}
        </button>
      );
    const to = links[c.kind];
    return to ? (
      <a key={c.kind} className={cls} style={style} href={to.href} {...(to.external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {inner}
      </a>
    ) : (
      <div key={c.kind} className={cls} style={style}>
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
