import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { EU_REPRESENTATIVE, LEGAL_UPDATED, UK_REPRESENTATIVE } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy", robots: { index: true, follow: true } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy" updated={LEGAL_UPDATED}>
      <p>
        Dibby helps a group make a plan, decide where to go and square up after. This is what we keep, why, and how to get rid of it. If
        anything here is unclear, email <a href="mailto:hello@dibby.social">hello@dibby.social</a>.
      </p>

      <p>
        Dibby is run by Ee Yern Ng, a sole trader in Sydney (ABN 97 837 335 531), who decides what happens to your data (the
        &ldquo;controller&rdquo;, in EU and UK terms).
      </p>

      <h2>What we keep</h2>
      <ul>
        <li>
          <strong>Your name.</strong> First and last, so your crew knows who&rsquo;s coming. Everyone on a plan sees the names of the others on it.
        </li>
        <li>
          <strong>Your email,</strong> if you sign in or add one, so you can sign in and keep your plans across devices. We don&rsquo;t show it to
          anyone.
        </li>
        <li>
          <strong>How people pay you back and the name on it</strong> (a PayID, or your local equivalent like an FPS ID, PayNow or a PayPal.Me name), if you add it, so people who owe you can pay you. Only people with a share on a bill you
          paid, who were confirmed as there on the day, can see it.
        </li>
        <li>
          <strong>What you do on a plan:</strong> your RSVP, votes, the times you&rsquo;re free, places you add, notes and messages, reactions, bills and
          who&rsquo;s paid, and recap answers. People on the plan see these.
        </li>
        <li>
          <strong>Pics you upload to a plan,</strong> up to three each. They&rsquo;re shrunk on your phone before they&rsquo;re sent, which
          also strips the location and camera details. They stay hidden until the host wraps up, and then only people who came can see them.
          They&rsquo;re kept in private storage and never at a public link. You can take yours down any time after they develop.
        </li>
        <li>
          <strong>Guests:</strong> if you join without an account, we keep your name and a signed cookie on your browser so Dibby knows it&rsquo;s you
          next time. The cookie lasts a year.
        </li>
        <li>
          <strong>Your calendar link,</strong> if you have an account and turn it on. It&rsquo;s a private address your calendar app checks for
          plans you&rsquo;re going to once they have a time. Anyone with the link can see those plans, so keep it to yourself. You can reset it from{" "}
          the <a href="/account">You</a> tab at any time and the old link stops working.
        </li>
        <li>
          <strong>Reports and blocks.</strong> If you report something, we keep the report, a copy of what it said and who sent it, so we can act on it. If you block someone,
          we keep that so we can hide them from you. The person you report or block isn&rsquo;t told it was you.
        </li>
        <li>
          <strong>Usage counts:</strong> we log moments like &ldquo;a plan was made&rdquo;, &ldquo;a vote was cast&rdquo; or &ldquo;a bill was
          settled&rdquo;, with IDs only (no names, messages, places or amounts), to see whether Dibby is working. When someone opens a plan link
          they&rsquo;re not on yet, we count it with a random ID kept in that browser, which isn&rsquo;t tied to a name or account.
        </li>
      </ul>

      <h2>Money</h2>
      <p>
        Dibby never holds or moves money. Settling up happens in your own banking or payment app, with the details the person added. Balances are private: you see your
        own share, the person who paid sees their bill, and everyone else sees how many have settled.
      </p>

      <h2>The AI on your plans</h2>
      <p>
        Every plan has Dibby, an AI helper, marked &ldquo;AI&rdquo; wherever it answers so it&rsquo;s never mistaken for a person. It only works when someone asks it something in
        &ldquo;Ask Dibby&rdquo;. Then what they asked, the plan&rsquo;s details (what, when, where, the vote, who&rsquo;s going) and the names of the people on it go to our AI
        provider, Anthropic, so it can answer. It doesn&rsquo;t read people&rsquo;s notes or messages. Some answers, like what you need to know or which day works, are worked out
        here and don&rsquo;t go to the AI at all. Older versions of the app let people tag @dibby in a message; then the last 20 messages on that plan go too. Your email and payment
        details never do. Anthropic handles this on our behalf and doesn&rsquo;t train its models on it. The app asks for your OK the first time. It doesn&rsquo;t remember anything between plans and never mentions money or anything
        personal. The one exception is crews, below.
      </p>
      <p>
        <strong>Crews.</strong> On a crew&rsquo;s plans, Dibby also knows a little about the crew, so its ideas fit: the areas you usually go to, places you&rsquo;ve been and the days
        and times that tend to work, all worked out from the crew&rsquo;s own plans, plus any food likes and dislikes members choose to add from a set list. There&rsquo;s no
        place for allergies or anything health-related. Dibby gets the food as counts (&ldquo;spicy: 3&rdquo;), never who picked what. Everyone in the crew can see all of
        this in the app under Crew settings, What Dibby knows, and remove anything it&rsquo;s picked up. Only you can change your own food picks, and they&rsquo;re deleted when you
        leave the crew.
      </p>
      <p>
        Scanning a receipt works the same way. If whoever paid says OK, the photo of the receipt goes to Anthropic so the items can be read off it, and nothing else about the plan does.
        The photo stays with the bill: while people are tapping what they had, everyone who came can see it, and once it&rsquo;s split, only the people on that bill can. It&rsquo;s deleted with the plan.
      </p>

      <h2>The app and the browser</h2>
      <p>
        The Dibby app for iPhone and Android uses the same account and keeps the same data as the website. It doesn&rsquo;t collect anything
        extra about you.
      </p>

      <h2>Places and your location</h2>
      <p>
        Place search and place details (photos, reviews, hours) come from Google Maps. We only store a place&rsquo;s ID. If you let Dibby use your
        location for &ldquo;near me&rdquo;, it&rsquo;s rounded to about 100&nbsp;m, used once to steer the search, and never saved or sent to the
        AI. A place someone types in (like their home) shows its name to anyone with the plan link, and its address only to people on the plan.
      </p>

      <h2>Who else handles your data</h2>
      <ul>
        <li>Supabase: our database and sign-in.</li>
        <li>Vercel: hosts the app.</li>
        <li>Anthropic: Dibby&rsquo;s answers when someone asks it something, and reading receipts when whoever paid says OK.</li>
        <li>Google Maps Platform: place search, place details and weather.</li>
        <li>Resend: sends sign-in links and, if you opt in, beta updates.</li>
        <li>Sentry: crash reports, so we can fix what breaks. We don&rsquo;t send it names, messages or amounts.</li>
        <li>Apple and Google: if you use the Dibby app, you get it from their app stores, under their own privacy policies.</li>
      </ul>
      <p>
        Some of these companies store or process data outside Australia, mostly in the United States. We only share what each one needs to do
        its job. For people in the EU or UK, these transfers rely on the safeguards the law allows, such as the European Commission&rsquo;s
        standard contractual clauses or the EU&ndash;US Data Privacy Framework (and the UK equivalents). Email us for a copy of the safeguards
        that apply.
      </p>
      <p>
        We don&rsquo;t sell your data or use it for ads. If places ever pay to show up as a suggestion, they&rsquo;ll be marked Sponsored, and we
        won&rsquo;t use your data to aim them at you.
      </p>

      <h2>Emails</h2>
      <p>
        We send sign-in links when you ask for one. Beta updates are opt-in: off unless you switch them on, and every one has an unsubscribe link
        that works without signing in.
      </p>

      <h2>Deleting your stuff</h2>
      <ul>
        <li>
          <strong>Guests:</strong> tap &ldquo;Remove me from this plan&rdquo; on a plan to delete your name and data from it.
        </li>
        <li>
          <strong>Accounts:</strong> go to the <a href="/account">You</a> tab and tap &ldquo;Delete my account&rdquo;. Your sign-in, email, payment details, calendar link and any date of
          birth you gave in the early beta are deleted. On plans you were part of, you show as &ldquo;Former member&rdquo;, so everyone else&rsquo;s bills still add up.
          Notes and messages you posted on a plan stay there for the group, under that name. If you&rsquo;d rather they went too, email us and
          we&rsquo;ll delete them.
        </li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        Your account and what&rsquo;s on your plans stay until you delete them, or until the plan is deleted. Reports and blocks are kept while
        they&rsquo;re needed to keep people safe and deal with complaints. Crash reports are deleted by Sentry after its standard retention
        period, and usage counts only ever hold IDs.
      </p>

      <h2>Automated decisions</h2>
      <p>
        Dibby doesn&rsquo;t use automated decisions that have legal or similarly significant effects on you. The AI suggests places and reads
        receipts, but people decide what happens. A filter stops a short list of slurs from being posted; everything else that gets reported is
        checked by a person.
      </p>

      <h2>Under 16s</h2>
      <p>
        Dibby is for people 16 and up. If you think someone younger has joined, email{" "}
        <a href="mailto:hello@dibby.social">hello@dibby.social</a> and we&rsquo;ll delete their details.
      </p>

      <h2>Your rights</h2>
      <p>
        We follow the Australian Privacy Principles. You can ask what we hold about you, ask us to correct it, or complain, by emailing{" "}
        <a href="mailto:hello@dibby.social">hello@dibby.social</a>. If you&rsquo;re not happy with our answer, you can go to the Office of the
        Australian Information Commissioner (OAIC).
      </p>

      <h2>If you&rsquo;re in the EU or UK</h2>
      <p>The GDPR and UK GDPR give you more rights, and we&rsquo;re glad to honour them wherever you are.</p>
      <p>
        <strong>Why we use your data (our legal bases):</strong>
      </p>
      <ul>
        <li>
          <strong>To run the service you asked for:</strong> your name, email, plans, votes, notes and messages, photos, bills and payment details, place search,
          sign-in emails and crash reports.
        </li>
        <li>
          <strong>Your consent:</strong> sending messages to the AI and reading receipts (asked the first time), crew food likes, your calendar
          link, location for &ldquo;near me&rdquo; and beta update emails. You can take consent back at any time; it doesn&rsquo;t undo what was
          done before.
        </li>
        <li>
          <strong>Our legitimate interests:</strong> usage counts to see if the app works, keeping reports and blocks to keep people safe, and
          what the crew&rsquo;s own plans say about where and when it usually goes. You can object to any of these.
        </li>
        <li>
          <strong>The law:</strong> keeping what we must, for example to deal with illegal content.
        </li>
      </ul>
      <p>
        <strong>Your rights:</strong> to see your data and get a copy you can take elsewhere, to correct it, to have it deleted, to limit how we
        use it, to object, and to take back consent. Email <a href="mailto:hello@dibby.social">hello@dibby.social</a> and we&rsquo;ll answer
        within a month. You can also complain to the data protection authority where you live or work (in the UK, the ICO).
      </p>
      {EU_REPRESENTATIVE && (
        <p>
          <strong>Our representative in the EU:</strong> {EU_REPRESENTATIVE}
        </p>
      )}
      {UK_REPRESENTATIVE && (
        <p>
          <strong>Our representative in the UK:</strong> {UK_REPRESENTATIVE}
        </p>
      )}
    </LegalPage>
  );
}
