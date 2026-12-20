import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Child safety standards", robots: { index: true, follow: true } };

const UPDATED = "21 December 2026";

/** Dibby's published standards against child sexual abuse and exploitation (CSAE), linked from Google Play. */
export default function ChildSafety() {
  return (
    <LegalPage title="Child safety standards" updated={UPDATED}>
      <p>
        Dibby is for people 16 and older. We have zero tolerance for child sexual abuse and exploitation (CSAE) of any kind, including child
        sexual abuse material (CSAM), grooming, sextortion and any sexualised content involving someone under 18.
      </p>

      <h2>What&rsquo;s not allowed</h2>
      <ul>
        <li>Sharing, asking for, or linking to sexual images or videos of anyone under 18, real or generated.</li>
        <li>Contacting or befriending a young person to sexually exploit them, or pressuring anyone with intimate images.</li>
        <li>Using plans, chats, crews, photos or Dibby&rsquo;s AI to do any of the above, or to help someone else do it.</li>
      </ul>

      <h2>How to report it</h2>
      <p>
        In the app or on the web, tap the three dots on a message, photo or person, or &ldquo;Report this plan&rdquo;, and pick &ldquo;Breaks the
        law&rdquo;. It&rsquo;s hidden for you straight away and a person looks at every report within 24 hours. You can also email{" "}
        <a href="mailto:hello@dibby.social">hello@dibby.social</a>. If a child is in immediate danger, call 000 in Australia, or your local
        emergency number.
      </p>

      <h2>What we do</h2>
      <ul>
        <li>Remove the content and permanently remove the account responsible from Dibby.</li>
        <li>Keep the evidence needed for an investigation, and don&rsquo;t share it with anyone else.</li>
        <li>
          Report it to the authorities: the Australian Centre to Counter Child Exploitation (ACCCE), the eSafety Commissioner, and the US National
          Center for Missing &amp; Exploited Children (NCMEC), as the law requires.
        </li>
        <li>A filter also stops a list of words about sexual violence from being posted at all.</li>
      </ul>

      <h2>Contact</h2>
      <p>
        Our point of contact for child safety is Ee Yern Ng, who runs Dibby (ABN 97 837 335 531):{" "}
        <a href="mailto:hello@dibby.social">hello@dibby.social</a>. See also our <a href="/terms">Terms</a> and{" "}
        <a href="/privacy">Privacy</a>.
      </p>
    </LegalPage>
  );
}
