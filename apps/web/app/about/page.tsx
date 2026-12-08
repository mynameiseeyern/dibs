import type { Metadata } from "next";
import { Wordmark } from "@/components/Logo";
import { AccountButton } from "@/components/AccountButton";
import { SiteFooter } from "@/components/SiteFooter";
import { AllFree, BrowserOrApp, TheCatch } from "@/components/FreeAndApp";
import { HowItWorks, MoneyPromise } from "@/components/HowItWorks";
import * as Button from "@/components/ui/button";
import { whoIsHere } from "@/lib/viewer";

export const metadata: Metadata = {
  title: "About Dibby",
  description: "What Dibby is, how it works, and why it's free.",
  alternates: { canonical: "/about" },
};

/**
 * What Dibby is, for anyone, signed in or not (the menu's About Dibby). The front door has the same
 * story with the chat in the hero, but it sends signed-in people to their plans, so About lives here.
 */
export default async function About() {
  const here = await whoIsHere();
  return (
    <main className="page landing">
      <header className="topbar">
        <Wordmark href="/" />
        <AccountButton here={here} />
      </header>

      <section className="landing__hero">
        <h1 className="title-h2">About Dibby</h1>
        <p className="paragraph-lg muted">
          Dibby gets your group chat from &ldquo;we should&rdquo; to a day, a spot and who&rsquo;s coming. Then it works out who owes what.
        </p>
      </section>

      <HowItWorks />

      <AllFree />

      <BrowserOrApp />

      <MoneyPromise />

      <TheCatch />

      <section className="section" aria-labelledby="hi-h">
        <h2 id="hi-h" className="title-h5">
          Say hi
        </h2>
        <p className="paragraph-md muted">
          Got an idea, found a bug or just want to say hi? Email <a href="mailto:hello@dibby.social">hello@dibby.social</a> or use{" "}
          <a href="/support">help and feedback</a>.
        </p>
      </section>

      <Button.Root asChild variant="primary" size="large" block>
        <a href={here.organiser ? "/home" : "/new"}>{here.organiser ? "Back to your plans" : "Make a plan, it’s free"}</a>
      </Button.Root>

      <SiteFooter />
    </main>
  );
}
