import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { EU_REPRESENTATIVE, LEGAL_UPDATED } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms", robots: { index: true, follow: true } };

export default function Terms() {
  return (
    <LegalPage title="Terms" updated={LEGAL_UPDATED}>
      <p>The short version: Dibby is a free beta for planning things with your mates. Be decent, and know what it does and doesn&rsquo;t do.</p>

      <h2>Who can use it</h2>
      <p>
        You need to be 16 or older to use Dibby. By joining a plan, making one or signing in, you agree to these terms. Anyone 16+ with a plan link can join it as a guest. You&rsquo;re responsible for who you share
        your plan links with: anyone with the link can see the plan&rsquo;s name, time and place name.
      </p>
      <p>
        Organisers and co-hosts run their plans: they can edit them, close spots, take places off a vote and call plans off. If
        you use the Dibby app, Apple&rsquo;s or Google&rsquo;s app store terms apply too.
      </p>

      <h2>It&rsquo;s a beta</h2>
      <p>
        Things will change, and sometimes break. We&rsquo;ll do our best to keep your plans safe, but don&rsquo;t rely on Dibby as the only record
        of anything important.
      </p>

      <h2>Money</h2>
      <p>
        Dibby never holds, moves or guarantees money. It works out who owes what and shows payment details (like a PayID) so you can pay each other from your own
        bank. Whether and how people pay is between you and them. Spinning the wheel is a bit of fun between friends; nobody has to opt in.
      </p>

      <h2>The AI and places</h2>
      <p>
        Dibby, the helper on every plan, is an AI, and it&rsquo;s marked &ldquo;AI&rdquo; wherever it answers. It can get things wrong, so check a place&rsquo;s details before you go. Place details come from Google Maps and may be
        out of date. Dibby isn&rsquo;t responsible for venues, bookings or what happens on the day.
      </p>

      <h2 id="rules">Be decent</h2>
      <p>
        <strong>There&rsquo;s zero tolerance here for objectionable content or abusive users.</strong> That covers bullying, harassment, hate, threats, sexual content,
        scams and anything illegal. Break it and we&rsquo;ll remove the content and can remove you from Dibby for good. Anything that
        sexualises or exploits children is reported to the authorities: see our <a href="/child-safety">child safety standards</a>.
      </p>
      <ul>
        <li>Don&rsquo;t use Dibby to harass anyone, or to share anything illegal, hateful or that isn&rsquo;t yours to share.</li>
        <li>Don&rsquo;t try to break, overload or get around how Dibby works.</li>
        <li>Hosts can take places off a vote, delete messages, take down photos, remove people and call plans off. We can remove content or accounts that break these terms.</li>
      </ul>

      <h2 id="reporting">Reporting and blocking</h2>
      <p>
        Tap the three dots on a message or a person, or &ldquo;Report this plan&rdquo;, to report something. If you think it breaks the law, pick
        &ldquo;Breaks the law&rdquo; and tell us which law and why. It&rsquo;s hidden for you straight away and we look at every report within 24
        hours. You can block someone the same way, and you won&rsquo;t see their messages or photos on any plan. Or email{" "}
        <a href="mailto:hello@dibby.social">hello@dibby.social</a>.
      </p>

      <h2 id="moderation">How we moderate</h2>
      <ul>
        <li>
          <strong>Before posting:</strong> a filter stops a short list of slurs and words about sexual violence from being posted. That&rsquo;s the
          only automatic step.
        </li>
        <li>
          <strong>After a report:</strong> a person checks it against these terms and the law. We can leave it up, take it down, call a plan off,
          or remove someone from Dibby. Hosts can also tidy up their own plans.
        </li>
        <li>
          <strong>What we tell you:</strong> if you have an account and we take down something of yours, you get a message in Updates saying what
          came down, why, and which rule it broke. If you reported something, you hear what we decided.
        </li>
        <li>
          <strong>If you disagree:</strong> reply to that message, or email <a href="mailto:hello@dibby.social">hello@dibby.social</a>, and a
          person will look again. If you&rsquo;re in the EU you can also go to a certified out-of-court dispute settlement body, or to court.
        </li>
        <li>
          <strong>Repeat offenders:</strong> people who keep posting things that break these terms, or keep sending reports that are clearly
          baseless, can be suspended.
        </li>
      </ul>

      <h2>Copyright</h2>
      <p>
        If something on Dibby infringes your copyright, email <a href="mailto:hello@dibby.social">hello@dibby.social</a> with your name and contact details, what the work is, where it
        appears on Dibby (a link to the plan), and a statement that you own it or act for the owner and believe the use isn&rsquo;t allowed. We&rsquo;ll take it down if the
        claim stands, and we remove people who keep infringing.
      </p>

      <h2>Our responsibility</h2>
      <p>
        Dibby is free and provided as it is. To the extent the law allows, we aren&rsquo;t liable for losses from using it, like a missed plan, a
        venue that&rsquo;s closed or a mate who doesn&rsquo;t pay you back. Nothing here takes away your rights under the Australian Consumer
        Law.
      </p>

      <h2>Your stuff</h2>
      <p>
        What you post stays yours. You let Dibby store it and show it to the people on your plan so the app works. See{" "}
        <a href="/privacy">Privacy</a> for what we keep and how to delete it.
      </p>

      <h2>Leaving, and changes to these terms</h2>
      <p>
        You can stop using Dibby or delete your account from the <a href="/account">You</a> tab at any time. If we change these terms in a big way,
        we&rsquo;ll say so in the app or by email first. These terms are governed by the laws of New South Wales, Australia.
      </p>

      <h2>Contact</h2>
      <p>
        Dibby is run by Ee Yern Ng, a sole trader in Sydney (ABN 97 837 335 531). Questions or problems:{" "}
        <a href="mailto:hello@dibby.social">hello@dibby.social</a>.
      </p>
      <p>
        <strong>For people and authorities in the EU</strong> (the Digital Services Act&rsquo;s single point of contact):{" "}
        <a href="mailto:hello@dibby.social">hello@dibby.social</a>, in English.
        {EU_REPRESENTATIVE && <> Our legal representative in the EU is {EU_REPRESENTATIVE}.</>}
      </p>
    </LegalPage>
  );
}
