"use client";

import { useState, type ReactNode } from "react";

/** Once you're in, your answer is one quiet line. Change opens the buttons (and the +1) again. */
export function InRow({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="plan-row-wrap">
      <div className="plan-row">
        <span className="plan-row__tick" aria-hidden="true">
          <i className="ri-check-line" />
        </span>
        <span className="plan-row__text">{label}</span>
        <button type="button" className="plan-row__end" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Done" : "Change"}
        </button>
      </div>
      {open && <div className="plan-row__open">{children}</div>}
    </div>
  );
}
