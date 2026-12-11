import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

// The App Store's Support URL: how to reach a real person, plus the answers people ask for most.
export const metadata: Metadata = {
  title: "Help",
  description: "Get help with the Dibby app and dibby.social: signing in, plans, reporting someone, deleting your account.",
  robots: { index: true, follow: true },
};

export default function Support() {
  return (
    <LegalPage title="Help" updated="8 December 2026">
      <p>
        Stuck, found a bug, or got an idea? Email <a href="mailto:hello@dibby.social">hello@dibby.social</a> and a real person gets back to you,
        usually within a day. Say which phone you&rsquo;re on and what you were trying to do.
      </p>
      <p>
        Signed in? You can also <a href="/inbox/new?from=support">send feedback here</a>, add screenshots, and follow along in{" "}
        <a href="/inbox">Updates and announcements</a> as we sort it.
      </p>

      <h2>Signing in</h2>
      <p>
        You don&rsquo;t need an account to make or join a plan. To keep your plans on more than one device, sign in with your email: we send a
        6-digit code, no password. No code? Check your junk folder, then try again after a minute.
      </p>

      <h2>My plans aren&rsquo;t on my other phone</h2>
      <p>
        Plans made without an account live on the device you made them on. Add your email on that device (Your account → Add your email), then
        sign in with the same email on the other one and they come across.
      </p>

      <h2>Can&rsquo;t go any more</h2>
      <p>
        Open the plan and change your answer to Can&rsquo;t go, or swipe right on it in My plans. Hosting? Use the ⋯ on the plan to call it off,
        and everyone sees it&rsquo;s not happening.
      </p>

      <h2>Reporting or blocking someone</h2>
      <p>
        On a plan, tap Report or block at the bottom. In a chat, press and hold a message. In Who&rsquo;s going, press and hold a person. Blocking
        hides what they post from you straight away. We look at every report within 24 hours.
      </p>

      <h2>Money</h2>
      <p>
        Dibby never holds or moves money. Bills are split for you, and people pay each other directly, by PayID or their local equivalent. If something looks off with a
        payment, sort it with the person you paid, or email us if you think someone&rsquo;s misusing the app.
      </p>

      <h2 id="delete-account">Deleting your account</h2>
      <p>
        In the app: Your account → Delete my account. On the web: <a href="/account">dibby.social/account</a>. It removes your account and what&rsquo;s
        tied to it. See <a href="/privacy">Privacy</a> for exactly what goes and what stays.
      </p>
    </LegalPage>
  );
}
