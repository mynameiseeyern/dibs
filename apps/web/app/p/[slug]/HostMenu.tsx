"use client";

import { useState, useTransition } from "react";
import type { Rsvp } from "@dibs/shared/types";
import * as Button from "@/components/ui/button";
import * as Modal from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";

type To = "cohost" | "guest" | "organiser";

/** Someone on the plan this person could be merged into. */
export type MergeTarget = { id: string; name: string; detail: string; suggested: boolean };

/**
 * The organiser's menu on someone in the who's going list: make them a co-host, hand the whole
 * plan over, or take them off it. Handing over and taking off are confirmed first.
 */
export function HostMenu({
  name,
  role,
  canRun,
  why,
  setHost,
  rejoin,
  canManage = true,
  merge,
  mergeTargets = [],
  rsvp = null,
  setRsvp,
  remove,
}: {
  name: string;
  role: "cohost" | "guest";
  /** Going and has the app. */
  canRun: boolean;
  /** Why they can't run it, when they can't. */
  why: string | null;
  /** `leaving`, when handing over: you can't make it, so you're not going any more. */
  setHost: (to: To, leaving?: boolean) => Promise<{ error?: string; name?: string }>;
  /** For people without an account: a link that puts them back on this plan. */
  rejoin?: () => Promise<{ url?: string; error?: string }>;
  /** The organiser: co-host and hand-over options. Co-hosts only get the link. */
  canManage?: boolean;
  /** For guests: fold this spot into another one that's the same person. */
  merge?: (intoId: string) => Promise<{ error?: string; name?: string }>;
  mergeTargets?: MergeTarget[];
  /** The organiser: change their answer for them. */
  rsvp?: Rsvp | null;
  setRsvp?: (rsvp: Rsvp) => Promise<{ error?: string; waitlisted?: boolean }>;
  /** The organiser: take them off the plan (not a ban). Asks first. */
  remove?: () => Promise<{ error?: string; name?: string }>;
}) {
  const first = name.split(" ")[0];
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [merging, setMerging] = useState<"pick" | MergeTarget | null>(null);
  const [removing, setRemoving] = useState(false);
  const [pending, start] = useTransition();

  const run = (to: To, done: string, leaving = false) =>
    start(async () => {
      const res = await setHost(to, leaving);
      setOpen(false);
      setConfirming(false);
      if (res.error) toast.error(res.error);
      else toast.success(done);
    });

  const answer = (r: Rsvp) =>
    start(async () => {
      const res = await setRsvp!(r);
      setOpen(false);
      if (res.error) toast.error(res.error);
      else if (res.waitlisted) toast.success(`It's full, so ${first}'s on the waitlist`);
      else toast.success(`${first}'s down as ${{ in: "going", maybe: "a maybe", out: "can't go" }[r]}`);
    });

  const mergeInto = (t: MergeTarget) =>
    start(async () => {
      const res = await merge!(t.id);
      setOpen(false);
      setMerging(null);
      if (res.error) toast.error(res.error);
      else toast.success("Merged into one spot", { description: `If ${first} opens the plan in the other browser, send them their link from here.` });
    });

  const takeOff = () =>
    start(async () => {
      const res = await remove!();
      setOpen(false);
      setRemoving(false);
      if (res.error) toast.error(res.error);
      else toast.success(`${first}'s off the plan`);
    });

  const canMerge = Boolean(merge) && mergeTargets.length > 0;
  const title = removing ? `Take ${first} off the plan?` : merging === "pick" ? `Merge ${first} with…` : merging ? "Merge these two?" : confirming ? `Hand the plan over to ${first}?` : name;

  return (
    <>
      <Button.Root type="button" mode="ghost" variant="neutral" iconOnly className="person__menu" aria-label={`Options for ${name}`} onClick={() => setOpen(true)}>
        <i className="ri-more-2-fill db-icon" aria-hidden="true" />
      </Button.Root>
      <Modal.Root
        open={open}
        onOpenChange={(o) => {
          if (pending) return;
          setOpen(o);
          if (!o) {
            setConfirming(false);
            setMerging(null);
            setRemoving(false);
          }
        }}
      >
        <Modal.Content>
          <Modal.Header title={title} />
          <Modal.Body>
            {setRsvp && !confirming && !merging && !removing && (
              <div className="rsvp mb-3" role="group" aria-label={`${first}'s answer`}>
                {(["in", "maybe", "out"] as const).map((r) => (
                  <Button.Root key={r} type="button" variant={rsvp === r ? "primary" : "neutral"} mode={rsvp === r ? "filled" : "lighter"} className="px-2" aria-pressed={rsvp === r} disabled={pending} onClick={() => rsvp !== r && answer(r)}>
                    {{ in: "Going", maybe: "Maybe", out: "Can\u2019t go" }[r]}
                  </Button.Root>
                ))}
              </div>
            )}
            {removing ? (
              <p>
                {first} comes off the list, their votes come off and their spot&rsquo;s freed up. Their chat messages stay, and the chat will say you took them off.
                They can join again if they&rsquo;ve got the link.
              </p>
            ) : merging === "pick" ? (
              <>
                <p>Same person twice? Pick the spot to keep. {first}&rsquo;s votes, chat and RSVP move onto it, and this spot goes.</p>
                <ul className="merge-pick">
                  {mergeTargets.map((t) => (
                    <li key={t.id}>
                      <Button.Root variant="neutral" mode="stroke" size="large" block disabled={pending} onClick={() => setMerging(t)}>
                        <span className="merge-pick__name">
                          <span className="label-md">{t.name}</span>
                          <span className="paragraph-xs muted">{t.suggested ? `Same name · ${t.detail}` : t.detail}</span>
                        </span>
                        <i className="ri-arrow-right-s-line db-icon" aria-hidden="true" />
                      </Button.Root>
                    </li>
                  ))}
                </ul>
              </>
            ) : merging ? (
              <p>
                {name}&rsquo;s spot goes, and their votes and chat move to {merging.name}. If one says going and the other says maybe, going wins.
                The chat will say you merged them.
              </p>
            ) : confirming ? (
              <p>
                {first} becomes the organiser: they run the vote, wrap-up and bills, and can hand it back. Stay on as a co-host, or if you can&rsquo;t make it, your spot&rsquo;s freed up.
              </p>
            ) : !canManage ? (
              <p>{`${first} joined without the app. If their browser forgot them, send them their link and they're back on this plan.`}</p>
            ) : canRun ? (
              <p>{role === "cohost" ? `${first} helps run this plan.` : `Get ${first} to help run this plan, or hand it over completely.`}</p>
            ) : (
              <p>{why}</p>
            )}
            {rejoin && canManage && !confirming && !merging && !removing && <p className="paragraph-sm muted">Browser forgot them? Send them their link and they&rsquo;re back on this plan.</p>}
          </Modal.Body>
          <Modal.Footer>
            {removing ? (
              <>
                <Button.Root variant="error" size="large" block disabled={pending} onClick={takeOff}>
                  {pending ? "Taking them off…" : "Take off the plan"}
                </Button.Root>
                <Button.Root variant="neutral" mode="lighter" size="large" block disabled={pending} onClick={() => setRemoving(false)}>
                  Back
                </Button.Root>
              </>
            ) : merging === "pick" ? (
              <Button.Root variant="neutral" mode="lighter" size="large" block disabled={pending} onClick={() => setMerging(null)}>
                Back
              </Button.Root>
            ) : merging ? (
              <>
                <Button.Root size="large" block disabled={pending} onClick={() => mergeInto(merging)}>
                  {pending ? "Merging…" : "Merge them"}
                </Button.Root>
                <Button.Root variant="neutral" mode="lighter" size="large" block disabled={pending} onClick={() => setMerging("pick")}>
                  Back
                </Button.Root>
              </>
            ) : confirming ? (
              <>
                <Button.Root size="large" block disabled={pending} onClick={() => run("organiser", `${first}'s running it now`)}>
                  {pending ? "Handing over…" : "Hand over, stay as co-host"}
                </Button.Root>
                <Button.Root variant="neutral" mode="stroke" size="large" block disabled={pending} onClick={() => run("organiser", `${first}'s running it now`, true)}>
                  Hand over, I can&rsquo;t go
                </Button.Root>
                <Button.Root variant="neutral" mode="lighter" size="large" block disabled={pending} onClick={() => setConfirming(false)}>
                  Back
                </Button.Root>
              </>
            ) : (
              <>
                {!canManage ? null : role === "cohost" ? (
                  <Button.Root variant="neutral" mode="lighter" size="large" block disabled={pending} onClick={() => run("guest", `${first}'s not a co-host any more`)}>
                    <i className="ri-user-unfollow-line db-icon" aria-hidden="true" />
                    Remove as co-host
                  </Button.Root>
                ) : (
                  canRun && (
                    <Button.Root variant="neutral" mode="lighter" size="large" block disabled={pending} onClick={() => run("cohost", `${first}'s a co-host now`)}>
                      <i className="ri-user-star-line db-icon" aria-hidden="true" />
                      Make co-host
                    </Button.Root>
                  )
                )}
                {canManage && canRun && (
                  <Button.Root variant="neutral" mode="lighter" size="large" block disabled={pending} onClick={() => setConfirming(true)}>
                    <i className="ri-vip-crown-line db-icon" aria-hidden="true" />
                    Hand the plan over
                  </Button.Root>
                )}
                {canMerge && (
                  <Button.Root variant="neutral" mode="lighter" size="large" block disabled={pending} onClick={() => setMerging("pick")}>
                    <i className="ri-git-merge-line db-icon" aria-hidden="true" />
                    Merge with someone
                  </Button.Root>
                )}
                {rejoin && (
                  <Button.Root
                    variant="neutral"
                    mode="lighter"
                    size="large"
                    block
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const res = await rejoin();
                        if (!res.url) return void toast.error(res.error ?? "Couldn't make the link.");
                        const text = `${first}, here's your Dibby link to get back on the plan. It's just for you: ${res.url}`;
                        try {
                          if (navigator.share) await navigator.share({ text });
                          else {
                            await navigator.clipboard.writeText(res.url);
                            toast.success("Link copied", { description: `Send it to ${first} directly, not the group.` });
                          }
                        } catch (e) {
                          if ((e as Error).name !== "AbortError") toast.info(`Send this to ${first}`, { description: res.url, duration: 12000 });
                        }
                      })
                    }
                  >
                    <i className="ri-link db-icon" aria-hidden="true" />
                    Send {first} their link
                  </Button.Root>
                )}
                {remove && (
                  <Button.Root variant="error" mode="lighter" size="large" block disabled={pending} onClick={() => setRemoving(true)}>
                    <i className="ri-close-circle-line db-icon" aria-hidden="true" />
                    Take off the plan
                  </Button.Root>
                )}
                <Modal.Close asChild>
                  <Button.Root mode="ghost" variant="neutral" size="large" block>
                    Close
                  </Button.Root>
                </Modal.Close>
              </>
            )}
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>
    </>
  );
}
