"use client";

import * as Button from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { NOTES_ONLY } from "@dibs/shared/activity";

/**
 * Where the composer was, for everyone but the hosts (Activity, ARV-172): talking it out happens
 * in the group chat people already have, so this hands the plan to it, and Ask Dibby is a tap away.
 */
export function TalkItOut({ text, url, askHref }: { text: string; url: string; askHref: string | null }) {
  async function share() {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text, url });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      toast.success("Copied. Paste it in the group chat");
    } catch {
      toast.error("Couldn't copy the link. Copy it from the address bar instead.");
    }
  }

  return (
    <div className="talk-it-out">
      <p className="paragraph-sm muted">{NOTES_ONLY}</p>
      <div className="talk-it-out__row">
        <Button.Root type="button" size="medium" onClick={share}>
          <Button.Icon as="i" className="ri-share-forward-line" />
          Share to the group chat
        </Button.Root>
        {askHref ? (
          <Button.Root asChild variant="neutral" mode="stroke" size="medium">
            <a href={askHref}>
              <Button.Icon as="i" className="ri-sparkling-line" />
              Ask Dibby
            </a>
          </Button.Root>
        ) : null}
      </div>
    </div>
  );
}
