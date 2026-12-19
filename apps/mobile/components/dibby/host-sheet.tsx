// The organiser's options for someone on the who's going list (the web's HostMenu): change their
// answer, make them a co-host or take it back, hand the plan over, or take them off the plan. Handing over asks first,
// since only they can hand it back, and asks whether you're still coming: stay on as a co-host, or you can't go.
// Taking someone off asks first too (not a ban: their chat stays and they can join again from the link).

import { useState } from "react";
import { View } from "react-native";
import * as Haptics from "expo-haptics";
import type { PlanDetail, PlanPerson } from "@dibs/shared/api";
import * as Button from "@/components/ui/button";
import * as Modal from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { removeMember, setHost, setMemberRsvp } from "@/lib/api";

export type Going = PlanPerson;

const ANSWERS = [
  { value: "in", label: "Going", down: "going" },
  { value: "maybe", label: "Maybe", down: "a maybe" },
  { value: "out", label: "Can't go", down: "can't go" },
] as const;

/** The sheet slides away before the plan changes under it (can't go hides the list it's opened from). */
const AFTER_SHEET = 350;

export function HostSheet({ slug, person: picked, onClose, onReport, apply }: { slug: string; person: Going | null; onClose: () => void; onReport: (g: Going) => void; apply: (d: PlanDetail) => void }) {
  const [busy, setBusy] = useState(false);
  const [handing, setHanding] = useState(false);
  const [removing, setRemoving] = useState(false);
  // Keep their name up while the sheet slides away.
  const [person, setPerson] = useState(picked);
  if (picked && picked !== person) setPerson(picked);
  const first = person?.name.split(" ")[0] ?? "them";
  const cohost = person?.role === "cohost";
  const block = person?.host_block ?? null;
  const why = block === "no-account" ? `${first} joined without an account. They need one to help run a plan.` : block === "waitlist" ? `${first}'s on the waitlist, so they can't help run it yet.` : block ? `${first} needs to be going to help run this plan.` : null;

  function close() {
    if (busy) return;
    setHanding(false);
    setRemoving(false);
    onClose();
  }

  const run = (to: "cohost" | "guest" | "organiser", done: string, leaving = false) => save((id) => setHost(slug, id, to, leaving), () => done);
  const answer = (a: (typeof ANSWERS)[number]) =>
    save(
      (id) => setMemberRsvp(slug, id, a.value),
      (d) => (d.going?.find((g) => g.id === person?.id)?.waitlisted ? `It's full, so ${first}'s on the waitlist` : `${first}'s down as ${a.down}`)
    );

  async function save(work: (id: string) => Promise<PlanDetail>, done: (d: PlanDetail) => string) {
    if (!person?.id) return;
    setBusy(true);
    try {
      const next = await work(person.id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setHanding(false);
      setRemoving(false);
      onClose();
      setTimeout(() => {
        apply(next);
        toast.success(done(next));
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
        {removing ? (
          <>
            <Modal.Header
              title={`Take ${first} off the plan?`}
              description={`${first} comes off the list, their votes come off and their spot's freed up. Their chat messages stay, and the chat will say you took them off. They can join again if they've got the link.`}
            />
            <Modal.Footer>
              <Button.Root variant="error" size="large" block disabled={busy} onPress={() => save((id) => removeMember(slug, id), () => `${first}'s off the plan`)}>
                {busy ? "Taking them off…" : "Take off the plan"}
              </Button.Root>
              <Button.Root variant="neutral" mode="ghost" size="large" block disabled={busy} onPress={() => setRemoving(false)}>
                Back
              </Button.Root>
            </Modal.Footer>
          </>
        ) : handing ? (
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
            {person?.rsvp !== undefined ? (
              <View className="flex-row gap-2" accessibilityRole="radiogroup" accessibilityLabel={`${first}'s answer`}>
                {ANSWERS.map((a) => {
                  const on = person.rsvp === a.value;
                  return (
                    <Button.Root
                      key={a.value}
                      className="flex-1 px-2"
                      variant={on ? "primary" : "neutral"}
                      mode={on ? "filled" : "lighter"}
                      disabled={busy}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => !on && answer(a)}
                    >
                      {a.label}
                    </Button.Root>
                  );
                })}
              </View>
            ) : null}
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
              <Button.Root variant="error" mode="lighter" size="large" block disabled={busy} onPress={() => setRemoving(true)}>
                <Button.Icon name="close-circle-line" />
                Take off the plan
              </Button.Root>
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
