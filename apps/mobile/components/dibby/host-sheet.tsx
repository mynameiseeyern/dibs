// The organiser's options for someone on the who's going list (the web's HostMenu): make them a
// co-host or take it back, or hand the plan over. Handing over asks first, since only they can hand
// it back, and asks whether you're still coming: stay on as a co-host, or you can't go.

import { useState } from "react";
import * as Haptics from "expo-haptics";
import type { PlanDetail } from "@dibs/shared/api";
import * as Button from "@/components/ui/button";
import * as Modal from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { setHost } from "@/lib/api";

export type Going = NonNullable<PlanDetail["going"]>[number];

/** The sheet slides away before the plan changes under it (can't go hides the list it's opened from). */
const AFTER_SHEET = 350;

export function HostSheet({ slug, person: picked, onClose, onReport, apply }: { slug: string; person: Going | null; onClose: () => void; onReport: (g: Going) => void; apply: (d: PlanDetail) => void }) {
  const [busy, setBusy] = useState(false);
  const [handing, setHanding] = useState(false);
  // Keep their name up while the sheet slides away.
  const [person, setPerson] = useState(picked);
  if (picked && picked !== person) setPerson(picked);
  const first = person?.name.split(" ")[0] ?? "them";
  const cohost = person?.role === "cohost";
  const block = person?.host_block ?? null;
  const why = block === "no-account" ? `${first} joined without an account. They need one to help run a plan.` : block === "waitlist" ? `${first}'s on the waitlist, so they can't help run it yet.` : block ? `${first} isn't going right now.` : null;

  function close() {
    if (busy) return;
    setHanding(false);
    onClose();
  }

  async function run(to: "cohost" | "guest" | "organiser", done: string, leaving = false) {
    if (!person?.id) return;
    setBusy(true);
    try {
      const next = await setHost(slug, person.id, to, leaving);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setHanding(false);
      onClose();
      setTimeout(() => {
        apply(next);
        toast.success(done);
      }, AFTER_SHEET);
    } catch (e) {
      toast.error("Couldn't do that", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal.Root open={Boolean(picked)} onOpenChange={(o) => !o && close()}>
      <Modal.Content>
        {handing ? (
          <>
            <Modal.Header title={`Hand the plan to ${first}?`} description={`${first} becomes the organiser and runs the vote, wrap-up and bills. Only they can hand it back.`} />
            <Modal.Footer>
              <Button.Root size="large" block disabled={busy} onPress={() => run("organiser", `${first}'s running it now`)}>
                {busy ? "Handing over…" : "Hand over, stay as co-host"}
              </Button.Root>
              <Button.Root variant="neutral" mode="stroke" size="large" block disabled={busy} onPress={() => run("organiser", `${first}'s running it now`, true)}>
                Hand over, I can&apos;t go
              </Button.Root>
              <Button.Root variant="neutral" mode="ghost" size="large" block disabled={busy} onPress={() => setHanding(false)}>
                Back
              </Button.Root>
            </Modal.Footer>
          </>
        ) : (
          <>
            <Modal.Header title={person?.name ?? ""} description={why ?? (cohost ? `${first} helps run this plan.` : `Get ${first} to help run this plan, or hand it over if you can't make it.`)} />
            <Modal.Footer>
              {cohost ? (
                <Button.Root variant="neutral" mode="lighter" size="large" block disabled={busy} onPress={() => run("guest", `${first}'s not a co-host any more`)}>
                  <Button.Icon name="user-unfollow-line" />
                  Remove as co-host
                </Button.Root>
              ) : !block ? (
                <Button.Root variant="neutral" mode="lighter" size="large" block disabled={busy} onPress={() => run("cohost", `${first}'s a co-host now`)}>
                  <Button.Icon name="shield-user-line" />
                  Make co-host
                </Button.Root>
              ) : null}
              {!block ? (
                <Button.Root variant="neutral" mode="lighter" size="large" block disabled={busy} onPress={() => setHanding(true)}>
                  <Button.Icon name="vip-crown-line" />
                  Hand the plan over
                </Button.Root>
              ) : null}
              <Button.Root variant="neutral" mode="ghost" size="large" block disabled={busy} onPress={() => person && onReport(person)}>
                Report or block
              </Button.Root>
            </Modal.Footer>
          </>
        )}
      </Modal.Content>
    </Modal.Root>
  );
}
