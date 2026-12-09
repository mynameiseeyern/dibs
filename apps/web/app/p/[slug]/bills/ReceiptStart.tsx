"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as Button from "@/components/ui/button";
import * as Checkbox from "@/components/ui/checkbox";
import * as Hint from "@/components/ui/hint";
import * as Input from "@/components/ui/input";
import * as Label from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { compressPhoto } from "@/lib/compress-photo";
import { PayField } from "@/components/PayField";
import { defaultMethod, METHOD, type PayMethod } from "@dibs/shared/pay-methods";
import { currencyFor } from "@dibs/shared/currencies";

const CONSENT_KEY = "dibs:ai-consent";

/**
 * Scan a receipt (ARV-33): what it was for, a photo of the receipt, and the payer's OK for Dibby's
 * AI to read it. Without the OK it still works: they type the items in.
 */
export function ReceiptStart({ slug, needsPayid, region = null, currency = null }: { slug: string; needsPayid: boolean; region?: string | null; /** The plan's currency once it has a bill; null: the region's. */ currency?: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [pay, setPay] = useState<{ method: PayMethod; value: string }>({ method: defaultMethod(region), value: "" });
  // Ticked only if they've already said OK to Dibby's AI on this browser (components/AiConsent.tsx).
  const [ai, setAi] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(CONSENT_KEY) === "yes") setAi(true);
    } catch {}
  }, []);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!file) return void toast.error("Take a photo of the receipt first.");
    if (needsPayid && !pay.value.trim()) return void toast.error(`Add your ${METHOD[pay.method].label} so people can pay you back.`);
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
      form.set("currency", currency ?? currencyFor(region));
      if (needsPayid) {
        form.set("payid", pay.value);
        form.set("pay_method", pay.method);
      }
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

  return (
    <div className="form">
      <div className="flex flex-col gap-2">
        <Label.Root htmlFor="r-title">What for</Label.Root>
        <Input.Root>
          <Input.Wrapper>
            <Input.Input id="r-title" placeholder="Dinner" maxLength={80} autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Input.Wrapper>
        </Input.Root>
      </div>

      <div className="flex flex-col gap-2">
        <Label.Root asChild>
          <span>The receipt</span>
        </Label.Root>
        <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <Button.Root type="button" variant="neutral" mode="stroke" block onClick={() => input.current?.click()}>
          <i className={`${file ? "ri-check-line" : "ri-camera-line"} db-icon`} aria-hidden="true" />
          {file ? "Got it. Take another?" : "Take a photo of the receipt"}
        </Button.Root>
        <Hint.Root>Flat, in good light, the whole thing in frame. Only people on the bill can see it.</Hint.Root>
      </div>

      {needsPayid && <PayField id="r-payid" region={region} hint="Only people on the bill see it." value={pay} onChange={setPay} />}

      <label className="flex items-start gap-3">
        <Checkbox.Root checked={ai} onCheckedChange={(v) => setAi(v === true)} className="mt-0.5" />
        <span className="paragraph-sm">
          Let Dibby read the items off it. The photo goes to Claude, made by Anthropic, and nothing else about the plan does.{" "}
          <a href="/privacy" target="_blank" rel="noreferrer">
            Privacy
          </a>
        </span>
      </label>

      <Button.Root type="button" size="large" block disabled={busy || !file} onClick={send}>
        {busy ? (ai ? "Reading it…" : "Saving…") : "Next: who had what"}
      </Button.Root>
    </div>
  );
}
