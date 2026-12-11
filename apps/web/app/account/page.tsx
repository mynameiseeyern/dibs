import { SaveSpot } from "@/components/SaveSpot";
import { guestRejoinUrl } from "@/lib/rejoin";
import { Wordmark } from "@/components/Logo";
import { Monogram } from "@/components/Monogram";
import { BETA_LIST } from "@dibs/email";
import { store, usingSupabase } from "@/lib/store";
import { whoIsHere } from "@/lib/viewer";
import { formatAud, rouletteTally } from "@dibs/shared/bills";
import { deleteAccountAction, forgetDeviceAction, signOutAction, switchAccountAction } from "../actions";
import { DeleteAccount } from "./DeleteAccount";
import { ThemePicker } from "./ThemePicker";
import { SoundToggle } from "./SoundToggle";
import { SiteFooter } from "@/components/SiteFooter";
import { KeepPlansForm } from "./KeepPlansForm";
import { BetaUpdatesToggle } from "./BetaUpdatesToggle";
import { CalendarFeed } from "./CalendarFeed";
import { resetCalendarLink } from "./calendar-actions";
import { feedPath } from "@/lib/calendar";
import { siteUrl } from "@/lib/site";
import * as Button from "@/components/ui/button";
import { BlockedPeople } from "./BlockedPeople";
import { PayDetails } from "./PayDetails";
import { decodePay } from "@dibs/shared/pay-methods";
import { requestRegion } from "@/lib/region";
import { unblockPerson } from "@/app/p/[slug]/moderation-actions";

export const metadata = { title: "You" };
export const dynamic = "force-dynamic";

export default async function Account() {
  const here = await whoIsHere();
  const { organiser, guest, name } = here;
  const viewer = organiser ? `u:${organiser.id}` : guest ? `g:${guest.id}` : null;
  const blocked = viewer ? await store.listBlocks(viewer).catch(() => []) : [];
  // Fails soft so the page still works if the mailing_list migration hasn't run yet.
  const betaUpdates = organiser ? await store.getSubscription(BETA_LIST, { userId: organiser.id }).catch(() => null) : null;
  // Accounts only: the link is made the first time they open this page. Fails soft if the
  // calendar_feeds migration hasn't run yet.
  const calendarToken = organiser ? await store.calendarFeedToken(organiser.id).catch(() => null) : null;
  const profile = organiser ? await store.getProfile(organiser.id).catch(() => null) : null;
  const region = organiser ? await requestRegion() : null;

  // Lifetime roulette record: every spun bill on every plan you're on, counted for your member id there.
  const memberships = [...(organiser ? await store.listPlansForUser(organiser.id) : []), ...(guest ? await store.listPlansForGuest(guest.id) : [])];
  const record = { played: 0, lost: 0, paidCents: 0 };
  for (const { plan, member } of memberships) {
    const bills = (await store.listBills(plan.id)).filter((b) => b.split_mode === "roulette" && b.roulette_loser_id);
    const mine = rouletteTally(bills).find((r) => r.memberId === member.id);
    if (mine) {
      record.played += mine.played;
      record.lost += mine.lost;
      record.paidCents += mine.paidCents;
    }
  }

  return (
    <main className="page">
      <header className="topbar">
        <Wordmark href="/home" />
      </header>

      {!name ? (
        <section className="section">
          <h1 className="title-h3">You&rsquo;re not signed in</h1>
          <p className="muted">Sign in to see your plans, or open a plan link from the group chat.</p>
          <Button.Root asChild size="large" block>
            <a href="/login?next=/home">
              Sign in
            </a>
          </Button.Root>
        </section>
      ) : (
        <section className="db-card section account-who">
          <Monogram name={name} colour="violet" size="lg" />
          <div>
            <h1 className="title-h4">{name}</h1>
            <p className="paragraph-sm muted">
              {organiser ? (organiser.email ?? "Signed in") : "Guest on this browser, no account"}
            </p>
          </div>
        </section>
      )}

      {record.played > 0 && (
        <section className="db-card section account-record" aria-labelledby="rec-h">
          <h2 id="rec-h" className="subheading-sm eyebrow">Your wheel record</h2>
          <p className="title-h4">
            {record.lost === 0 ? `Dodged ${record.played} ${record.played === 1 ? "spin" : "spins"}` : `Lost ${record.lost} of ${record.played}`}
          </p>
          <p className="paragraph-sm muted">
            {record.lost === 0 ? "Not a cent from a spin. Charmed." : `${formatAud(record.paidCents)} paid from losing spins. ${record.lost === record.played && record.played >= 2 ? "Cursed." : "Could be worse."}`}
          </p>
        </section>
      )}

      {guest && !organiser && (
        <section className="db-card section" aria-labelledby="keep-h">
          <h2 id="keep-h" className="title-h5">Keep your plans on every device</h2>
          <p className="paragraph-sm muted">
            Right now you&rsquo;re only on this browser. Add your email and your plans come with you to your phone, laptop or the WhatsApp browser.
          </p>
          <KeepPlansForm demo={!usingSupabase} />
        </section>
      )}

      {guest && !organiser && <SaveSpot url={guestRejoinUrl(guest.id)} name={[guest.first_name, guest.last_name].filter(Boolean).join(" ")} always />}

      {organiser && profile && (
        <section id="pay" className="db-card section" aria-labelledby="pay-h">
          <h2 id="pay-h" className="title-h5">Getting paid back</h2>
          <PayDetails region={region} saved={decodePay(profile.payid)} />
        </section>
      )}

      {organiser && (
        <section id="email" className="db-card section" aria-labelledby="email-h">
          <h2 id="email-h" className="title-h5">Emails from Dibby</h2>
          <BetaUpdatesToggle initial={betaUpdates?.subscribed ?? false} email={organiser.email} />
        </section>
      )}

      {organiser && calendarToken && (
        <section id="calendar" className="db-card section" aria-labelledby="calendar-h">
          <h2 id="calendar-h" className="title-h5">Your calendar</h2>
          <CalendarFeed url={`${siteUrl()}${feedPath(calendarToken)}`} reset={resetCalendarLink} />
        </section>
      )}

      {organiser && (
        <section className="db-card section" aria-labelledby="inbox-h">
          <h2 id="inbox-h" className="title-h5">Updates</h2>
          <p className="paragraph-sm muted">What&rsquo;s new, and a place to send a bug or an idea. You&rsquo;ll get a reply here.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button.Root asChild variant="neutral" mode="lighter">
              <a href="/inbox">See updates</a>
            </Button.Root>
            <Button.Root asChild variant="neutral" mode="lighter">
              <a href="/inbox/new?from=account">Send feedback</a>
            </Button.Root>
          </div>
        </section>
      )}

      <section className="db-card section" aria-labelledby="theme-h">
        <h2 id="theme-h" className="title-h5">Look and sound</h2>
        <ThemePicker />
        <SoundToggle />
      </section>

      {name && (
        <section className="section">
          <Button.Root asChild variant="neutral" mode="lighter" block>
            <a href="/home">
              <i className="ri-calendar-event-line db-icon" aria-hidden="true" />
              Your plans
            </a>
          </Button.Root>
          {organiser ? (
            <>
              <form action={switchAccountAction}>
                <Button.Root variant="neutral" mode="lighter" block>
                  <i className="ri-user-shared-line db-icon" aria-hidden="true" />
                  Switch account
                </Button.Root>
              </form>
              <form action={signOutAction}>
                <Button.Root mode="ghost" block>Sign out</Button.Root>
              </form>
              <DeleteAccount action={deleteAccountAction} />
            </>
          ) : (
            <>
              <Button.Root asChild variant="neutral" mode="lighter" block>
                <a href="/login?next=/home">
                  <i className="ri-login-box-line db-icon" aria-hidden="true" />
                  I have an account
                </a>
              </Button.Root>
              <form action={forgetDeviceAction}>
                <Button.Root mode="ghost" block>Not {name.split(" ")[0]}? Forget me on this browser</Button.Root>
              </form>
            </>
          )}
        </section>
      )}
      <BlockedPeople people={blocked} unblock={unblockPerson} />
      <SiteFooter />
    </main>
  );
}
