"use client";

// The four buttons under a plan's cards, always the same ones in the same order: your answer, Share,
// Calendar and Ask Dibby (the app's components/dibby/plan-tiles.tsx). One that doesn't apply yet is
// left out. Tapping your answer opens the buttons to change it.

import { useState, type ReactNode } from "react";
import { AddToCalendar, type CalendarLinks } from "./AddToCalendar";
import { useShare, type ShareProps } from "./ShareButton";

export function PlanTiles({ answer, share, calendar, ask }: { /** Going: what the button says, and the picker it opens. */ answer: { label: string; picker: ReactNode } | null; share: ShareProps; calendar: CalendarLinks | null; ask: string | null }) {
  const [changing, setChanging] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const send = useShare(share);
  return (
    <div className="plan-tiles-wrap">
      <div className="plan-tiles">
        {answer && (
          <button type="button" className="plan-tile" aria-expanded={changing} aria-label={`${answer.label}. Change your answer`} onClick={() => setChanging((c) => !c)}>
            <span className="plan-tile__face plan-tile__face--in">
              <i className="ri-check-line" aria-hidden="true" />
            </span>
            {answer.label}
          </button>
        )}
        <button type="button" className="plan-tile" onClick={send}>
          <span className="plan-tile__face">
            <i className="ri-share-forward-line" aria-hidden="true" />
          </span>
          Share
        </button>
        {calendar && (
          <button type="button" className="plan-tile" aria-label="Add to calendar" onClick={() => setCalendarOpen(true)}>
            <span className="plan-tile__face">
              <i className="ri-calendar-line" aria-hidden="true" />
            </span>
            Calendar
          </button>
        )}
        {ask && (
          <a className="plan-tile" href={ask}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="plan-tile__face" src="/dibby/icon-192.png" alt="" width={60} height={60} />
            Ask Dibby
          </a>
        )}
      </div>
      {answer && changing && <div className="plan-tiles__answer">{answer.picker}</div>}
      {calendar && <AddToCalendar links={calendar} open={calendarOpen} setOpen={setCalendarOpen} />}
    </div>
  );
}
