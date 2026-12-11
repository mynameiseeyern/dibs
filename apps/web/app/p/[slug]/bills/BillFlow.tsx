"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatAud, ROULETTE_CAP_CENTS, rouletteAllowed } from "@dibs/shared/bills";
import { CURRENCIES, currencyFor, currencyName, currencySymbol } from "@dibs/shared/currencies";
import { defaultMethod, isPayMethod, METHOD, type PayMethod } from "@dibs/shared/pay-methods";
import { PayField } from "@/components/PayField";
import { FormError } from "@/components/Field";
import * as Button from "@/components/ui/button";
import * as Checkbox from "@/components/ui/checkbox";
import * as Input from "@/components/ui/input";
import * as Select from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { compressPhoto } from "@/lib/compress-photo";
import { DibbyAsks, type Pose } from "@/app/new/DibbyAsks";
import type { FormState } from "./actions";
import "@/app/new/plan-flow.css";
import "@/app/new/dibby-asks.css";
import "./bill-flow.css";

type Person = { id: string; name: string };
type Pay = { method: PayMethod; value: string };
type Mode = "even" | "exclude" | "amount" | "percent" | "roulette";
type Step = "total" | "split" | "who" | "receipt" | "pay";

/** A guest's pay details, remembered on this browser only (an account's are saved on the server). */
const PAY_KEY = "dibs:pay";
const CONSENT_KEY = "dibs:ai-consent";

const cents = (raw: string) => {
  const n = Number(raw.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};
const num = (raw: string | undefined) => {
  const n = Number(String(raw ?? "").replace(/[$,%\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const POSE: Record<Step, Pose> = { total: "phone", split: "think", who: "look", receipt: "point", pay: "hi" };

/**
 * "I paid for something", full screen and one thing at a time, like making a plan: the total (or a
 * photo of the receipt), how to split it, who's in on it when that matters, then where to pay you
 * back, filled in from last time. Same server action and rules as before; Dibby never moves money.
 */
export function BillFlow({
  slug,
  action,
  people,
  spin,
  region,
  currency,
  saved,
  account,
  meId,
}: {
  slug: string;
  action: (s: FormState, f: FormData) => Promise<FormState>;
  people: Person[];
  /** Hosted plans don't spin (ARV-45). */
  spin: boolean;
  region: string | null;
  /** The plan's currency once it has a bill; null lets this first bill pick. */
  currency: string | null;
  /** Their saved pay details (accounts), to fill in. */
  saved: { method: string; value: string } | null;
  account: boolean;
  meId: string;
}) {
  const router = useRouter();
  const [state, dispatch, pending] = useActionState(action, undefined);
  const [busy, setBusy] = useState(false);
  const working = pending || busy;

  const [path, setPath] = useState<"total" | "receipt">("total");
  const [step, setStep] = useState<Step>("total");
  const [dir, setDir] = useState<1 | -1>(1);

  const [title, setTitle] = useState("");
  const [total, setTotal] = useState("");
  const [cur, setCur] = useState<string>(currency ?? currencyFor(region));
  const [mode, setMode] = useState<Mode>("even");
  const [on, setOn] = useState<Set<string>>(new Set(people.map((p) => p.id)));
  const [parts, setParts] = useState<Record<string, string>>({});

  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const [ai, setAi] = useState(false);

  const fromSaved = saved && isPayMethod(saved.method) ? { method: saved.method, value: saved.value } : null;
  const [pay, setPay] = useState<Pay>(fromSaved ?? { method: defaultMethod(region), value: "" });
  const [hadSaved, setHadSaved] = useState(Boolean(fromSaved));
  const [editing, setEditing] = useState(!fromSaved);

  // A guest's last pay details and an earlier OK to Dibby's AI live on this browser.
  useEffect(() => {
    try {
      if (localStorage.getItem(CONSENT_KEY) === "yes") setAi(true);
      if (account || fromSaved) return;
      const raw = JSON.parse(localStorage.getItem(PAY_KEY) ?? "null") as Pay | null;
      if (raw && isPayMethod(raw.method) && typeof raw.value === "string" && raw.value.trim()) {
        setPay({ method: raw.method, value: raw.value });
        setHadSaved(true);
        setEditing(false);
      }
    } catch {}
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalCents = cents(total);
  const money = (c: number) => formatAud(c, cur);
  const symbol = currencySymbol(cur);
  const partsSum = people.reduce((n, p) => n + num(parts[p.id]), 0);
  const count = mode === "exclude" ? on.size : people.length;
  const each = count ? Math.floor(totalCents / count) : 0;
  const wheelOk = spin && rouletteAllowed(totalCents);

  // The wheel has a cap: a total over it goes back to an even split.
  useEffect(() => {
    if (mode === "roulette" && totalCents > 0 && !rouletteAllowed(totalCents)) setMode("even");
  }, [mode, totalCents]);

  const needsWho = mode === "exclude" || mode === "amount" || mode === "percent";
  const order: Step[] = path === "receipt" ? ["total", "receipt", "pay"] : ["total", "split", ...(needsWho ? (["who"] as const) : []), "pay"];
  const at = order.indexOf(step);
  const isLast = step === "pay";

  const question: Record<Step, string> = {
    total: "How much was it?",
    split: "How are we splitting it?",
    who: mode === "exclude" ? "Who's in on it?" : mode === "amount" ? "Who owes what?" : "Who's paying what share?",
    receipt: "Got the receipt?",
    pay: hadSaved && !editing ? "Same place as last time?" : "Where do they pay you?",
  };

  const ready =
    step === "total"
      ? totalCents > 0
      : step === "who"
        ? mode === "exclude"
          ? on.size > 0
          : mode === "amount"
            ? Math.round(partsSum * 100) === totalCents
            : Math.round(partsSum * 100) === 10000
        : step === "receipt"
          ? Boolean(file)
          : step === "pay"
            ? Boolean(pay.value.trim())
            : true;

  function go(next: Step, d: 1 | -1) {
    setDir(d);
    setStep(next);
    window.scrollTo({ top: 0 });
  }
  function back() {
    if (at <= 0) return;
    const prev = order[at - 1]!;
    if (prev === "total") setPath("total");
    go(prev, -1);
  }
  function next() {
    if (!ready || working) return;
    if (!isLast) return go(order[at + 1]!, 1);
    rememberHere();
    if (path === "receipt") return void sendReceipt();
    const f = new FormData();
    f.set("title", title);
    f.set("total", total);
    f.set("currency", cur);
    f.set("mode", mode);
    if (mode === "exclude") for (const id of on) f.append("on", id);
    if (mode === "amount" || mode === "percent") for (const p of people) if (parts[p.id]) f.set(`${mode}:${p.id}`, parts[p.id]!);
    f.set("pay_method", pay.method);
    f.set("payid", pay.value);
    startTransition(() => dispatch(f));
  }

  /** Guests: this browser keeps it for next time. Accounts: the server saves it with the bill. */
  function rememberHere() {
    if (account) return;
    try {
      localStorage.setItem(PAY_KEY, JSON.stringify(pay));
    } catch {}
  }

  function snap() {
    fileInput.current?.click();
  }

  async function sendReceipt() {
    if (!file) return;
    setBusy(true);
    try {
      let photo;
      try {
        photo = await compressPhoto(file, { maxEdge: 2400 });
      } catch {
        return void toast.error("Couldn't read that photo", { description: "Try another, or take one with the camera." });
      }
      const form = new FormData();
      form.set("photo", photo.blob, "receipt.jpg");
      form.set("title", title);
      form.set("currency", cur);
      form.set("payid", pay.value);
      form.set("pay_method", pay.method);
      if (ai) {
        form.set("ai_consent", "1");
        try {
          localStorage.setItem(CONSENT_KEY, "yes");
        } catch {}
      }
      const res = await fetch(`/p/${slug}/bills/receipt`, { method: "POST", body: form }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { id?: string; read?: boolean; error?: string } | null;
      if (!res?.ok || !body?.id) return void toast.error(body?.error ?? "Couldn't send that one", { description: res ? undefined : "Looks like you're offline." });
      if (ai && !body.read) toast.info("Dibby couldn't read that one", { description: "Type the items in. It only takes a sec." });
      else if (body.read) toast.success("Read it", { description: "Check the items, then everyone taps what they had." });
      router.push(`/p/${slug}/bills#receipt-${body.id}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const label = working
    ? path === "receipt" && ai
      ? "Reading it…"
      : "Saving…"
    : !isLast
      ? "Continue"
      : path === "receipt"
        ? "Next: who had what"
        : mode === "roulette"
          ? "Add it and get spinning"
          : "Add the bill";

  const choices: { id: Mode; icon: string; name: string; line: string; off?: string }[] = [
    { id: "even", icon: "ri-pie-chart-2-line", name: "Evenly", line: totalCents ? `${money(Math.floor(totalCents / Math.max(people.length, 1)))} each, ${people.length} ways` : `Between the ${people.length} who came` },
    { id: "exclude", icon: "ri-user-unfollow-line", name: "Evenly, not everyone", line: "Untick anyone who wasn’t in on it" },
    { id: "amount", icon: "ri-money-dollar-circle-line", name: "Set amounts", line: "Type what each person owes" },
    { id: "percent", icon: "ri-percent-line", name: "Percentages", line: "Everyone’s share out of 100%" },
    ...(spin
      ? [{ id: "roulette" as const, icon: "ri-donut-chart-line", name: "Spin the wheel", line: "Whoever it lands on pays the lot", off: wheelOk ? undefined : `The wheel’s for bills up to ${money(ROULETTE_CAP_CENTS)}` }]
      : []),
  ];

  return (
    <form
      noValidate
      className="pf bf"
      onSubmit={(e) => {
        e.preventDefault();
        next();
      }}
    >
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          e.target.value = "";
          if (!f) return;
          setFile(f);
          if (step === "total") {
            setPath("receipt");
            go("receipt", 1);
          }
        }}
      />

      <header className="pf-top">
        {step === "total" ? (
          <Button.Root asChild variant="neutral" mode="ghost" size="large" className="pf-top__back">
            <a href={`/p/${slug}/bills`} aria-label="Close">
              <Button.Icon as="i" className="ri-close-line" />
            </a>
          </Button.Root>
        ) : (
          <Button.Root type="button" variant="neutral" mode="ghost" size="large" className="pf-top__back" aria-label="Back" onClick={back} disabled={working}>
            <Button.Icon as="i" className="ri-arrow-left-line" />
          </Button.Root>
        )}
        <div className="pf-steps" role="img" aria-label={`Step ${at + 1} of ${order.length}`}>
          {order.map((s, i) => (
            <span key={s} className={i <= at ? "on" : undefined} />
          ))}
        </div>
        <span className="pf-top__gap" />
      </header>

      <DibbyAsks pose={POSE[step]} question={question[step]} size={96} id="bf-q" />

      <section key={step} className={`pf-step ${dir === 1 ? "pf-in-next" : "pf-in-back"}`} aria-labelledby="bf-q">
        {step === "total" && (
          <>
            <label className="bf-amount">
              <span className="bf-amount__sym" aria-hidden="true">{symbol}</span>
              <input
                className="bf-amount__input"
                inputMode="decimal"
                placeholder="0.00"
                autoFocus
                aria-label={`Total in ${currencyName(cur)}`}
                value={total}
                onChange={(e) => setTotal(e.target.value.replace(/[^\d.,]/g, ""))}
              />
            </label>
            {currency ? null : (
              <div className="bf-currency">
                <Select.Root value={cur} onValueChange={setCur}>
                  <Select.Trigger aria-label="Currency" className="w-auto">
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Content>
                    {CURRENCIES.map((c) => (
                      <Select.Item key={c} value={c}>
                        {currencyName(c)}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </div>
            )}
            <label className="pf-name">
              <span className="label-sm muted">What for (optional)</span>
              <input className="pf-big" placeholder="Dinner" maxLength={80} autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <p className="bf-or paragraph-sm">or</p>
            <Button.Root type="button" variant="neutral" mode="stroke" size="large" block onClick={snap}>
              <Button.Icon as="i" className="ri-camera-line" />
              Snap the receipt and split it by item
            </Button.Root>
          </>
        )}

        {step === "receipt" && (
          <>
            {preview && <img className="bf-photo" src={preview} alt="Your receipt" />}
            <Button.Root type="button" variant="neutral" mode="ghost" block onClick={snap}>
              <Button.Icon as="i" className="ri-camera-line" />
              Take another
            </Button.Root>
            <p className="paragraph-md muted pf-centre">Everyone taps what they had, and it&rsquo;s split by item. Only people on the bill can see the photo.</p>
            <label className="flex items-start gap-3">
              <Checkbox.Root checked={ai} onCheckedChange={(v) => setAi(v === true)} className="mt-0.5" />
              <span className="paragraph-sm">
                Let Dibby read the items off it. The photo goes to Claude, made by Anthropic, and nothing else about the plan does.{" "}
                <a href="/privacy" target="_blank" rel="noreferrer">
                  Privacy
                </a>
              </span>
            </label>
          </>
        )}

        {step === "split" && (
          <div className="pf-choices" role="group" aria-label="How to split it">
            {choices.map((c) => (
              <button key={c.id} type="button" className="pf-choice" aria-pressed={mode === c.id} disabled={Boolean(c.off)} onClick={() => setMode(c.id)}>
                <span className="pf-choice__ico">
                  <i className={c.icon} aria-hidden="true" />
                </span>
                <span className="pf-choice__text">
                  <b>{c.name}</b>
                  <span>{c.off ?? c.line}</span>
                </span>
              </button>
            ))}
            {totalCents % Math.max(people.length, 1) !== 0 && mode === "even" && <p className="paragraph-sm muted">Doesn&rsquo;t split evenly, so one person picks up the extra cent or two.</p>}
          </div>
        )}

        {step === "who" && (
          <>
            <div className="db-card">
              <div className="people">
                {people.map((p) => (
                  <label key={p.id} className="tick">
                    <span className="label-md person__name">{p.id === meId ? "You" : p.name}</span>
                    {mode === "exclude" ? (
                      <>
                        <span className="money">{on.has(p.id) ? money(each) : "—"}</span>
                        <Checkbox.Root
                          checked={on.has(p.id)}
                          onCheckedChange={() =>
                            setOn((s) => {
                              const n = new Set(s);
                              if (n.has(p.id)) n.delete(p.id);
                              else n.add(p.id);
                              return n;
                            })
                          }
                          aria-label={`${p.name} is on this bill`}
                        />
                      </>
                    ) : (
                      <Input.Root asChild className="split-part">
                        <span>
                          <Input.Wrapper asChild>
                            <span>
                              {mode === "amount" && <Input.InlineAffix className="money" aria-hidden="true">{symbol}</Input.InlineAffix>}
                              <Input.Input
                                inputMode="decimal"
                                className="money"
                                placeholder="0"
                                value={parts[p.id] ?? ""}
                                onChange={(e) => setParts((x) => ({ ...x, [p.id]: e.target.value }))}
                                aria-label={`${p.name}'s ${mode === "amount" ? "amount" : "percentage"}`}
                              />
                              {mode === "percent" && <Input.InlineAffix className="money" aria-hidden="true">%</Input.InlineAffix>}
                            </span>
                          </Input.Wrapper>
                        </span>
                      </Input.Root>
                    )}
                  </label>
                ))}
              </div>
            </div>
            <p className="paragraph-sm muted" aria-live="polite">
              {mode === "exclude"
                ? `${on.size} of ${people.length} in on it.`
                : mode === "amount"
                  ? `${money(Math.round(partsSum * 100))} of ${money(totalCents)}. Leave anyone who isn’t paying blank.`
                  : `${Number(partsSum.toFixed(2))}% of 100%. Any leftover cent goes to one person.`}
            </p>
          </>
        )}

        {step === "pay" &&
          (!editing ? (
            <>
              <div className="bf-saved">
                <span className="pf-choice__ico">
                  <i className={METHOD[pay.method].link ? "ri-link" : "ri-bank-line"} aria-hidden="true" />
                </span>
                <span className="bf-saved__text">
                  <span>{METHOD[pay.method].label}</span>
                  <b>{pay.value}</b>
                </span>
                <Button.Root type="button" variant="neutral" mode="stroke" size="small" onClick={() => setEditing(true)}>
                  Change
                </Button.Root>
              </div>
              <p className="paragraph-sm muted">Mates on this bill see it so they can pay you directly.</p>
            </>
          ) : (
            <>
              <PayField
                id="bf-payid"
                region={region}
                value={pay}
                onChange={setPay}
                hint={
                  account
                    ? "Mates on this bill see it so they can pay you. Saved for next time, and you can change it in You > Payment details."
                    : "Mates on this bill see it so they can pay you. This browser remembers it for next time."
                }
              />
            </>
          ))}
      </section>

      <div className="dock">
        <div className="dock__inner">
          <FormError error={state?.error} />
          <Button.Root type="button" variant={isLast ? "dibs" : "primary"} size="large" block disabled={working || !ready} onClick={next}>
            {label}
          </Button.Root>
        </div>
      </div>
    </form>
  );
}
