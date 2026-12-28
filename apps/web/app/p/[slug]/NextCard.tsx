"use client";

// The one thing to do next, under a plan's info cards (the app's components/dibby/next-card.tsx).
// What it says is worked out in @dibs/shared/next-card; this draws it and runs its button.

import { useState, useTransition } from "react";
import type { NextCard as Next } from "@dibs/shared/next-card";
import { Monogram } from "@/components/Monogram";
import * as Button from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useShare, type ShareProps } from "./ShareButton";

export function NextCard({ next, share, nudge, wrap, wrapHref }: { next: Next; share: ShareProps; nudge: () => Promise<{ error?: string }>; /** The wrap-up page's own action. */ wrap: (form: FormData) => Promise<void>; wrapHref: string; }) {
  const [busy, start] = useTransition();
  const send = useShare(share);
  const head = (
    <div className="next-card__head">
      <h2 id="next-h">{next.title}</h2>
      <p>{next.body}</p>
    </div>
  );

  if (next.action === "wrap")
    return (
      <form className="next-card next-card--wrap" aria-labelledby="next-h" action={wrap}>
        {head}
        <div className="next-card__people">
          {next.people?.map((p) => (
            <label key={p.id} className="next-person next-person--pick">
              <input type="checkbox" name="came" value={p.id} defaultChecked className="sr-only" aria-label={`${p.name} came`} />
              <span className="next-person__face">
                <Monogram name={p.name} colour={p.colour} />
                <i className="ri-check-line" aria-hidden="true" />
              </span>
              <span>{p.name.split(" ")[0]}</span>
            </label>
          ))}
        </div>
        <input type="hidden" name="next" value={next.bills ? "bills" : "none"} />
        <Button.Root size="large" block>
          {next.cta}
        </Button.Root>
        <a className="next-card__more" href={wrapHref}>
          Someone else came, or nothing to split
        </a>
      </form>
    );

  return (
    <section className={`next-card next-card--${next.kind}`} aria-labelledby="next-h">
      {head}
      {next.message && (
        <p className="next-card__bubble">
          {next.message.text} <span>{next.message.link}</span>
        </p>
      )}
      {next.people && (
        <ul className="next-card__people">
          {next.people.slice(0, 5).map((p) => (
            <li key={p.id} className="next-person next-person--waiting">
              <span className="next-person__face">
                <Monogram name={p.name} colour={p.colour} />
              </span>
              <span>{p.name.split(" ")[0]}</span>
            </li>
          ))}
        </ul>
      )}
      {next.facts && (
        <ul className="next-card__facts">
          {next.facts.map((f) => (
            <li key={f.sub}>
              <i className={`ri-${f.icon}`} aria-hidden="true" />
              <span>
                <strong>{f.text}</strong>
                {f.sub}
              </span>
            </li>
          ))}
        </ul>
      )}
      {next.action === "share" && (
        <Button.Root type="button" variant={next.kind === "invite" ? "dibs" : "primary"} size="large" block onClick={send}>
          {next.cta}
        </Button.Root>
      )}
      {next.action === "nudge" && (
        <Button.Root
          type="button"
          size="large"
          block
          disabled={busy}
          onClick={() =>
            start(async () => {
              const r = await nudge();
              if (r.error) toast.error(r.error);
              else toast.success("Nudged", { description: "Dibby let them know." });
            })
          }
        >
          {next.cta}
        </Button.Root>
      )}
    </section>
  );
}
