import { Wordmark } from "@/components/Logo";
import * as Button from "@/components/ui/button";

/** The inbox is for accounts: guests and signed-out visitors get this. */
export function SignedOut({ next }: { next: string }) {
  return (
    <main className="page">
      <header className="topbar">
        <Wordmark href="/home" />
      </header>
      <section className="section db-stack">
        <h1 className="title-h3">Updates and announcements</h1>
        <p className="muted">
          Sign in to see what&rsquo;s new, send us a bug or an idea, and follow
          along as we sort it.
        </p>
        <Button.Root asChild size="large" block>
          <a href={`/login?next=${encodeURIComponent(next)}`}>Sign in</a>
        </Button.Root>
        <p className="paragraph-sm muted">
          No account? Email{" "}
          <a href="mailto:hello@dibby.social">hello@dibby.social</a> and
          we&rsquo;ll get back to you.
        </p>
      </section>
    </main>
  );
}
