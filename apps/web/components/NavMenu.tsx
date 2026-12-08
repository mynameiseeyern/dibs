"use client";

import { useTransition } from "react";
import { signOutAction } from "@/app/actions";
import * as Modal from "@/components/ui/modal";
import * as Button from "@/components/ui/button";
import { Monogram } from "./Monogram";

type Props = {
  /** Who's on this browser: their name, or null for nobody. */
  name: string | null;
  /** Signed in with an account (not just a guest on this browser). */
  signedIn: boolean;
};

/**
 * The one menu in the top bar. With an account the trigger is your avatar; without one it's a kebab.
 * It opens a tall bottom sheet (the "You" sheet): who you are, the big rows (Your plans, your account),
 * a card pointing to the app for crews (app only), small links, then signing in or out at the bottom.
 * The app's version is apps/mobile/components/dibby/app-bar.tsx: keep the two in step.
 */
export function NavMenu({ name, signedIn }: Props) {
  const [pending, start] = useTransition();
  const guest = !signedIn && Boolean(name);
  return (
    <Modal.Root>
      <Modal.Trigger asChild>
        {signedIn && name ? (
          <button type="button" className="account-btn" aria-label={`You're ${name}. Menu`}>
            <Monogram name={name} colour="violet" />
          </button>
        ) : (
          <Button.Root type="button" variant="neutral" mode="ghost" iconOnly aria-label="Menu">
            <Button.Icon as="i" className="ri-more-2-fill" />
          </Button.Root>
        )}
      </Modal.Trigger>
      <Modal.Content
        aria-describedby={undefined}
        // Tall when there's someone here (the strip of Home above it says you haven't left); short otherwise.
        className={`max-h-[calc(100dvh-3.5rem)] gap-0 overflow-y-auto md:min-h-0 ${name ? "min-h-[calc(100dvh-3.5rem)]" : ""}`}
      >
        <header className="flex flex-col items-center gap-1 pb-6 pt-8 text-center">
          {name ? (
            <>
              <span className="mb-2">
                <Monogram name={name} colour="violet" size="xl" />
              </span>
              <Modal.Title className="m-0 font-display text-title-h4 text-text-strong-950">{name}</Modal.Title>
              {guest && <p className="m-0 text-paragraph-sm text-text-sub-600">On this browser, no account yet</p>}
            </>
          ) : (
            <Modal.Title className="m-0 font-display text-title-h4 text-text-strong-950">Hey there</Modal.Title>
          )}
        </header>

        {name && (
          <nav aria-label="You" className="overflow-hidden rounded-lg bg-bg-weak-50">
            <Row href="/home" icon="ri-calendar-event-line">
              Your plans
            </Row>
            {signedIn && (
              <Row href="/account" icon="ri-user-3-line" divider>
                Your account
              </Row>
            )}
            {guest && (
              <Row href="/account" icon="ri-mail-line" divider>
                Keep your plans
              </Row>
            )}
          </nav>
        )}

        <a
          href="/app"
          className="mt-3 flex min-h-[76px] items-center gap-3.5 rounded-lg bg-primary-lighter px-4 text-text-strong-950 no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          <i className="ri-group-line db-icon text-primary-dark" aria-hidden="true" />
          <span className="flex flex-1 flex-col py-3">
            <span className="font-display text-title-h6">Crews live in the app</span>
            <span className="text-paragraph-sm text-text-sub-600">Your regular groups, all in one spot</span>
          </span>
          <span className="rounded-full bg-primary-base px-3 py-1.5 text-label-sm text-static-white">Get it</span>
        </a>

        <nav aria-label="More" className="mt-3 flex flex-col px-1">
          <SmallLink href="/about">About Dibby</SmallLink>
          <SmallLink href="/support">Help and feedback</SmallLink>
          <SmallLink href="/privacy">Privacy</SmallLink>
          <SmallLink href="/terms">Terms</SmallLink>
        </nav>

        <div className={name ? "mt-auto pt-6" : "pt-6"}>
          {signedIn ? (
            <Button.Root
              type="button"
              variant="neutral"
              mode="stroke"
              size="large"
              block
              disabled={pending}
              onClick={() => start(() => signOutAction())}
            >
              {pending ? "Signing out…" : "Sign out"}
            </Button.Root>
          ) : (
            <Button.Root asChild variant="neutral" mode="stroke" size="large" block>
              <a href="/login?next=/home">Sign in</a>
            </Button.Root>
          )}
        </div>
      </Modal.Content>
    </Modal.Root>
  );
}

/** A big row: icon, title, arrow. 64px tall. */
function Row({ href, icon, divider, children }: { href: string; icon: string; divider?: boolean; children: React.ReactNode }) {
  return (
    <a
      href={href}
      className={`flex min-h-16 items-center gap-3.5 px-4 text-text-strong-950 no-underline hover:bg-bg-soft-200 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring ${divider ? "border-t border-stroke-soft-200" : ""}`}
    >
      <i className={`${icon} db-icon`} aria-hidden="true" />
      <span className="flex-1 font-display text-title-h5">{children}</span>
      <i className="ri-arrow-right-line db-icon text-text-soft-400" aria-hidden="true" />
    </a>
  );
}

function SmallLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="flex min-h-11 items-center text-label-sm text-text-sub-600 no-underline hover:text-text-strong-950">
      {children}
    </a>
  );
}
