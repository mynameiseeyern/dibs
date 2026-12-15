"use client";

import { useState, useTransition } from "react";
import * as Button from "@/components/ui/button";
import * as Modal from "@/components/ui/modal";
import { send } from "@/lib/send";

/**
 * A co-host's answer. They're going by being one, so there are no RSVP buttons, just a way out:
 * saying you can't go also ends co-hosting, so it asks first.
 */
export function CohostCard({ cantGo }: { cantGo: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  return (
    <section className="db-card section" aria-labelledby="cohost-h">
      <h2 id="cohost-h" className="label-md">You&rsquo;re in, and co-hosting</h2>
      <Button.Root type="button" variant="neutral" mode="lighter" block onClick={() => setOpen(true)}>
        I can&rsquo;t go
      </Button.Root>
      <Modal.Root open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <Modal.Content>
          <Modal.Header title="Can’t make it?" />
          <Modal.Body>
            <p>Your spot&rsquo;s freed up, you stop co-hosting, and the chat hears about it. If you can come after all, tap I&rsquo;m in. The organiser can make you a co-host again.</p>
          </Modal.Body>
          <Modal.Footer>
            <Button.Root
              size="large"
              block
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await send(cantGo, { what: "your answer" });
                  setOpen(false);
                })
              }
            >
              {pending ? "Saving…" : "I can’t go"}
            </Button.Root>
            <Modal.Close asChild>
              <Button.Root variant="neutral" mode="lighter" size="large" block disabled={pending}>
                Never mind
              </Button.Root>
            </Modal.Close>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>
    </section>
  );
}
