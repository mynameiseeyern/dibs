"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AskDibbyAnswer, AskDibbyKind, AskDibbyMenu } from "@dibs/shared/api";
import { REFINE_COPY, type AskKind, type Refine } from "@dibs/shared/ask-dibby";
import { DibbyAsks, type Pose } from "@/app/new/DibbyAsks";
import { Chip } from "@/app/new/chips";
import { AI_CONSENT_ASK, useAiConsent } from "@/components/AiConsent";
import { PlaceCard } from "@/components/maps/PlaceCard";
import * as Button from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { locate } from "@/lib/locate";
import { actAction, askAction } from "./actions";
import "@/app/new/plan-flow.css";
import "@/app/new/dibby-asks.css";
import "./ask.css";

// Ask Dibby on the web (P-ARV-8), the app's ask screen (apps/mobile/app/p/[slug]/ask.tsx): one
// request, one answer. Nothing reaches the plan or its chat until the answer's action is taken.

const ICON: Record<AskKind, string> = {
  spots: "ri-map-pin-line",
  pick: "ri-thumb-up-line",
  catch_up: "ri-time-line",
  know: "ri-information-line",
  share: "ri-chat-smile-2-line",
  day: "ri-calendar-check-line",
  nudge: "ri-notification-3-line",
  next: "ri-repeat-line",
  auto: "ri-sparkling-line",
  answer: "ri-question-answer-line",
};

const DONE: Record<string, string> = { add_spots: "Added to the vote", lock: "Locked in", vote: "Voted", day: "Day's set", nudge: "Nudged" };

/** The message and its link, as they'll land in the group chat. */
const withLink = (m: { text: string; url: string }) => `${m.text}\n${m.url}`;

/** Add a refine to the ask. Same spot and Somewhere new replace each other. */
const swap = (refines: Refine[], r: Refine): Refine[] => {
  const pair: Refine[] = ["same_spot", "somewhere_new"];
  return [...new Set([...refines.filter((x) => !pair.includes(r) || !pair.includes(x)), r])];
};

type Asked = { kind: AskDibbyKind; text: string; refines: Refine[]; skip: string[]; area?: string };
type Screen = { at: "menu" } | { at: "thinking"; ask: Asked } | { at: "answer"; ask: Asked; answer: AskDibbyAnswer };

export function AskFlow({ slug, menu, initialText, start = null }: { slug: string; menu: AskDibbyMenu; initialText: string; start?: AskKind | null }) {
  const router = useRouter();
  const consent = useAiConsent(AI_CONSENT_ASK);
  const [screen, setScreen] = useState<Screen>({ at: "menu" });
  const [typed, setTyped] = useState(initialText);
  const [busy, setBusy] = useState(false);

  async function run(ask: Asked) {
    // Nothing goes to the AI without their OK, once per browser.
    if (!(await consent.ensure())) return;
    setScreen({ at: "thinking", ask });
    const near = ask.kind === "spots" || ask.kind === "auto" ? await locate({ ask: false }) : null;
    const res = await askAction(slug, { kind: ask.kind, text: ask.text, refines: ask.refines, skip: ask.skip, area: ask.area, near });
    if (!res.answer) {
      toast.error(res.error ?? "brb, Dibby's having a moment. Try again in a sec.");
      setScreen({ at: "menu" });
      return;
    }
    // A freeform ask carries on as the request Dibby picked, so its refine chips work.
    setScreen({ at: "answer", ask: ask.kind === "auto" ? { ...ask, kind: res.answer.kind } : ask, answer: res.answer });
  }

  function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!typed.trim()) return;
    run({ kind: "auto", text: typed, refines: [], skip: [] });
  }

  // Opened for one request (Find spots from the vote, Catch me up from the plan): run it once, if it's on offer.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !start || !menu.can_ask || !menu.asks.some((a) => a.kind === start)) return;
    started.current = true;
    run({ kind: start, text: initialText, refines: [], skip: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function refine(r: Refine) {
    if (screen.at !== "answer") return;
    const { ask, answer } = screen;
    const shown = answer.places?.map((p) => p.place_id) ?? (answer.pick ? [answer.pick.option_id] : answer.day ? [answer.day.ref] : []);
    run({ ...ask, refines: r === "again" ? ask.refines : swap(ask.refines, r), skip: [...ask.skip, ...shown] });
  }

  /** Share sheet where there is one, else copy. Nothing's posted to the plan either way. */
  async function share(m: { text: string; url: string }) {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text: m.text, url: m.url });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    await copy(m);
  }

  async function copy(m: { text: string; url: string }) {
    try {
      await navigator.clipboard.writeText(withLink(m));
      toast.success("Copied. Paste it in the group chat");
    } catch {
      toast.error("Couldn't copy that. Press and hold the message to copy it.");
    }
  }

  async function take() {
    if (screen.at !== "answer" || !screen.answer.action || busy) return;
    const { answer } = screen;
    const action = answer.action!;
    if (action.kind === "share") {
      if (answer.message) await share(answer.message);
      return;
    }
    if (action.kind === "next") {
      // Opens make-a-plan, filled in. Nothing's made until they finish it.
      const n = answer.next;
      const q = new URLSearchParams();
      if (n?.title) q.set("q", n.title);
      if (n?.place_name) q.set("place_name", n.place_name);
      if (n?.place_id) q.set("place_id", n.place_id);
      router.push(`/new?${q}`);
      return;
    }
    setBusy(true);
    const res =
      action.kind === "add_spots"
        ? await actAction(slug, { action: "add_spots", place_ids: (answer.places ?? []).map((p) => p.place_id) })
        : action.kind === "day"
          ? await actAction(slug, { action: "day", day_source: answer.day!.source, day_ref: answer.day!.ref })
          : action.kind === "nudge"
            ? await actAction(slug, { action: "nudge" })
            : await actAction(slug, { action: action.kind, option_id: answer.pick!.option_id });
    if (res.error) {
      toast.error(res.error);
      setBusy(false);
      return;
    }
    toast.success(DONE[action.kind] ?? "Done");
    router.push(`/p/${slug}`);
    router.refresh();
  }

  const [pose, heading]: [Pose, string] =
    screen.at === "menu"
      ? ["hi", menu.can_ask ? "What can I do for you?" : (menu.note ?? "Dibby can't help with this one.")]
      : screen.at === "thinking"
        ? ["think", "On it…"]
        : [screen.answer.question ? "look" : "point", screen.answer.question?.text ?? screen.answer.line];

  return (
    <div className="pf ask">
      {consent.dialog}
      <header className="pf-top">
        {screen.at === "answer" ? (
          <Button.Root type="button" variant="neutral" mode="ghost" size="large" className="pf-top__back" aria-label="Ask something else" onClick={() => setScreen({ at: "menu" })} disabled={busy}>
            <Button.Icon as="i" className="ri-arrow-left-line" />
          </Button.Root>
        ) : (
          <Button.Root asChild variant="neutral" mode="ghost" size="large" className="pf-top__back">
            <a href={`/p/${slug}`} aria-label="Close">
              <Button.Icon as="i" className="ri-close-line" />
            </a>
          </Button.Root>
        )}
      </header>

      <DibbyAsks pose={pose} question={heading} size={112} id="ask-q" />

      <section className="pf-step" aria-labelledby="ask-q" aria-live="polite" aria-busy={screen.at === "thinking"}>
        {screen.at === "menu" && menu.can_ask ? (
          <>
            <form className="ask-free" onSubmit={send}>
              <label className="sr-only" htmlFor="ask-free">Ask Dibby anything</label>
              <input
                id="ask-free"
                className="pf-big"
                placeholder="Ask me anything…"
                maxLength={300}
                autoComplete="off"
                enterKeyHint="send"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
              <Button.Root type="submit" iconOnly size="large" aria-label="Ask" disabled={!typed.trim()}>
                <Button.Icon as="i" className="ri-arrow-up-line" />
              </Button.Root>
            </form>
            <p className="label-sm muted ask-or">Or tap one</p>
            <div className="pf-choices" role="group" aria-label="What to ask">
              {menu.asks.map((a) => (
                <button key={a.kind} type="button" className="pf-choice" onClick={() => run({ kind: a.kind, text: typed, refines: [], skip: [] })}>
                  <span className="pf-choice__ico">
                    <i className={ICON[a.kind]} aria-hidden="true" />
                  </span>
                  <span className="pf-choice__text">
                    <b>{a.label}</b>
                    <span>{a.hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : null}

        {screen.at === "thinking" ? (
          <p className="ask-thinking" role="status">
            <span className="dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="sr-only">Dibby&rsquo;s thinking</span>
          </p>
        ) : null}

        {screen.at === "answer" ? (
          <>
            {screen.answer.question ? (
              <div className="pf-chips" role="group" aria-label="Where abouts">
                {screen.answer.question.chips.map((c) => (
                  <Chip key={c} on={false} onClick={() => run({ ...screen.ask, area: c })}>
                    {c}
                  </Chip>
                ))}
              </div>
            ) : null}
            {screen.answer.places?.length ? (
              <div className="ask-places">
                {screen.answer.places.map((p) => (
                  <PlaceCard key={p.place_id} placeId={p.place_id} name={p.name} address={p.address} />
                ))}
              </div>
            ) : null}
            {screen.answer.pick ? <PlaceCard placeId={screen.answer.pick.place_id} name={screen.answer.pick.label} /> : null}
            {screen.answer.facts?.length ? (
              <ul className="ask-facts">
                {screen.answer.facts.map((f, i) => (
                  <li key={i}>
                    <i className={`ri-${f.icon} db-icon`} aria-hidden="true" />
                    <span>
                      <b>{f.text}</b>
                      {f.sub ? <span className="paragraph-sm muted">{f.sub}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {screen.answer.directions ? (
              <Button.Root asChild variant="neutral" mode="stroke" size="medium">
                <a href={screen.answer.directions} target="_blank" rel="noreferrer">
                  <Button.Icon as="i" className="ri-direction-line" />
                  Open in Maps
                </a>
              </Button.Root>
            ) : null}
            {screen.answer.message ? (
              <div className="ask-message">
                <p>{screen.answer.message.text}</p>
                <p className="ask-message__link">{screen.answer.message.url}</p>
                <Button.Root type="button" variant="neutral" mode="ghost" size="small" onClick={() => copy(screen.answer.message!)}>
                  <Button.Icon as="i" className="ri-file-copy-line" />
                  Copy
                </Button.Root>
              </div>
            ) : null}
            {screen.answer.refines.length ? (
              <div className="pf-chips" role="group" aria-label="Change the answer">
                {screen.answer.refines.map((r) => (
                  <Chip key={r} on={false} onClick={() => refine(r)}>
                    {r === "again" ? <i className="ri-refresh-line db-icon" aria-hidden="true" /> : null} {REFINE_COPY[r].label}
                  </Chip>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </section>

      {screen.at === "answer" && !screen.answer.question ? (
        <div className="dock">
          <div className="dock__inner">
            {screen.answer.action ? (
              <Button.Root type="button" size="large" block onClick={take} disabled={busy}>
                {screen.answer.action.label}
              </Button.Root>
            ) : (
              <Button.Root asChild variant="neutral" mode="stroke" size="large" block>
                <a href={`/p/${slug}`}>Done</a>
              </Button.Root>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
