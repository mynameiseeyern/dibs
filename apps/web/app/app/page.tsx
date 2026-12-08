import type { Metadata } from "next";
import { Wordmark } from "@/components/Logo";
import * as Button from "@/components/ui/button";
import { SiteFooter } from "@/components/SiteFooter";
import { AccountButton } from "@/components/AccountButton";
import { AllFree, BrowserOrApp, TheCatch } from "@/components/FreeAndApp";
import { currentOrganiser } from "@/lib/auth";
import { whoIsHere } from "@/lib/viewer";
import { AppWaitlist } from "./AppWaitlist";
import { BetaSteps } from "./BetaSteps";
import { headers } from "next/headers";
import { appLinks, deviceFrom, safeNext } from "@/lib/beta";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "The app",
  description: "Get the Dibby app. Free, like everything else.",
  robots: { index: true, follow: true },
  alternates: { canonical: "/app" },
};
export const dynamic = "force-dynamic";

/**
 * Where every "Get the Dibby app" goes: the steps to get it (App Store on iPhone, Play testing on
 * Android while that's open, lib/beta.ts), with a QR code on a computer. `?next=/c/…` or `/p/…`
 * brings them back to the invite or plan after. Android before its test opens gets the waitlist.
 */
export default async function AppPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [here, me, sp, h] = await Promise.all([whoIsHere(), currentOrganiser(), searchParams, headers()]);
  const { ios, android } = appLinks();
  const device = deviceFrom(h.get("user-agent"));
  const next = safeNext(sp.next);
  // Android before there's a Play test: waitlist for them.
  const onTheirPhone = device !== "android" || Boolean(android);
  const crew = next?.startsWith("/c/");
  const pageUrl = `${siteUrl()}/app${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  return (
    <main className="page landing">
      <header className="topbar">
        <Wordmark href="/" />
        <AccountButton here={here} />
      </header>

      {onTheirPhone ? (
        <section className="landing__hero">
          {device === "android" ? (
            <span className="landing__badge label-sm app-hero__status">
              <i className="ri-flask-line db-icon" aria-hidden="true" /> In beta on Android
            </span>
          ) : (
            <span className="landing__badge label-sm app-hero__status">
              <i className="ri-apple-fill db-icon" aria-hidden="true" /> On the App Store
            </span>
          )}
          <h1 className="title-h2">
            {crew ? "Crews live in the app. Jump in." : device === "android" ? "The app\u2019s in beta. Jump in." : "The app\u2019s out. Still free."}
          </h1>
          <p className="paragraph-lg muted">Free, like everything else. Crews, notifications and every plan in one spot.</p>
          <BetaSteps ios={ios} android={android} device={device} next={next} pageUrl={pageUrl} />
        </section>
      ) : (
      <section className="landing__hero">
        <span className="landing__badge label-sm app-hero__status">
          <i className="ri-time-line db-icon" aria-hidden="true" /> Coming to Android
        </span>
        <h1 className="title-h2">The app&rsquo;s on iPhone. Android&rsquo;s next.</h1>
        <p className="paragraph-lg muted">
          Notifications, every plan in one spot, and saved crews for the group you&rsquo;re always organising. Everything else already works right here in
          your browser.
        </p>
        <AppWaitlist signedIn={Boolean(me)} />
        <Button.Root asChild variant="neutral" mode="lighter" size="large" block>
          <a href="/new">Make a plan now</a>
        </Button.Root>
      </section>
      )}

      <BrowserOrApp appLink={false} appStatus={android ? "On iPhone, in beta on Android" : undefined} />

      <AllFree />

      <TheCatch />

      <SiteFooter />
    </main>
  );
}
