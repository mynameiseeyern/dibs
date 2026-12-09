import Link from "next/link";
import { notFound } from "next/navigation";
import { KIND_LABEL } from "@dibs/shared/inbox";
import { computeFunnel, computeMetrics, type LoggedEvent, type Rate } from "@dibs/shared/metrics";
import { reasonLabel } from "@dibs/shared/moderation";
import { isAdmin } from "@/lib/admin-access";
import { consoleStore, REQUEST_STATUS_LABEL } from "@/lib/console-store";
import { inbox } from "@/lib/inbox";
import { store } from "@/lib/store";
import { formatStamp } from "@/lib/time";
import { usageReport } from "@/lib/usage";

export const metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const hoursSince = (iso: string) => Math.floor((Date.now() - Date.parse(iso)) / HOUR);
const pct = (r: Rate) => (r.rate === null ? "–" : `${Math.round(r.rate * 100)}%`);
const usd = (n: number) => (n === 0 ? "$0" : n < 0.01 ? "<$0.01" : `$${n.toFixed(2)}`);

/** This week against the week before, as "+3" or "−2". */
function delta(now: number, before: number) {
  const d = now - before;
  return d === 0 ? "same as last week" : `${d > 0 ? "+" : "−"}${Math.abs(d)} on last week`;
}

const count = (events: LoggedEvent[], name: string, from: number, to: number) =>
  events.filter((e) => e.name === name && Date.parse(e.at) >= from && Date.parse(e.at) < to).length;

/** Everything that needs Ee today, then how it's going. Each card links to its page. */
export default async function Overview() {
  if (!(await isAdmin())) notFound();
  const now = Date.now();
  const [waiting, reports, requests, asks, releases, events, ai] = await Promise.all([
    inbox.listAllThreads({ needsReply: true }).catch(() => null),
    store.listOpenReports().catch(() => null),
    consoleStore.listRequests().catch(() => null),
    consoleStore.askCounts().catch(() => new Map<string, { threads: number; people: number }>()),
    consoleStore.listReleases().catch(() => null),
    store.listEvents(new Date(now - 30 * DAY).toISOString()).catch(() => [] as LoggedEvent[]),
    usageReport(7).catch(() => null),
  ]);

  const oldestWait = waiting?.length ? Math.max(...waiting.map((t) => hoursSince(t.last_message_at))) : 0;
  const oldestReport = reports?.length ? Math.max(...reports.map((r) => hoursSince(r.created_at))) : 0;
  const thisWeek = [now - 7 * DAY, now] as const;
  const lastWeek = [now - 14 * DAY, now - 7 * DAY] as const;
  const plansNow = count(events, "plan_created", ...thisWeek);
  const plansBefore = count(events, "plan_created", ...lastWeek);
  const joinsNow = count(events, "member_joined", ...thisWeek);
  const joinsBefore = count(events, "member_joined", ...lastWeek);
  const m = computeMetrics(events);
  const funnel = computeFunnel(events);
  const top = (requests ?? [])
    .filter((r) => r.status !== "shipped" && r.status !== "not_doing")
    .map((r) => ({ ...r, people: asks.get(r.id)?.people ?? 0 }))
    .sort((a, b) => b.people - a.people)
    .slice(0, 5);
  const drafts = (releases ?? []).filter((r) => !r.posted_at && !r.emailed_at);
  const lastOut = (releases ?? []).find((r) => r.posted_at || r.emailed_at);

  return (
    <main className="page">
      <header className="admin-head">
        <div>
          <h1 className="title-h3">Overview</h1>
          <p className="paragraph-sm muted">What needs you, then how it&rsquo;s going.</p>
        </div>
      </header>

      <section className="admin-grid" aria-label="Needs you">
        <Link href="/admin/inbox" className="admin-card">
          <div className="admin-card__head">
            <span className="label-md">Needs a reply</span>
            <i className="ri-arrow-right-line muted" aria-hidden="true" />
          </div>
          <span className={`admin-big ${oldestWait >= 20 ? "admin-alert" : ""}`}>{waiting === null ? "–" : waiting.length}</span>
          <span className="paragraph-xs muted">{waiting?.length ? `Oldest waiting ${oldestWait}h` : "All caught up"}</span>
        </Link>
        <Link href="/admin/reports" className="admin-card">
          <div className="admin-card__head">
            <span className="label-md">Open reports</span>
            <i className="ri-arrow-right-line muted" aria-hidden="true" />
          </div>
          <span className={`admin-big ${oldestReport >= 20 ? "admin-alert" : ""}`}>{reports === null ? "–" : reports.length}</span>
          <span className="paragraph-xs muted">{reports?.length ? `Oldest ${oldestReport}h. Apple wants action within 24h.` : "Nothing to look at"}</span>
        </Link>
        <Link href="/admin/releases" className="admin-card">
          <div className="admin-card__head">
            <span className="label-md">Releases</span>
            <i className="ri-arrow-right-line muted" aria-hidden="true" />
          </div>
          <span className="admin-big">{drafts.length}</span>
          <span className="paragraph-xs muted">
            {drafts.length === 1 ? "draft" : "drafts"} · {lastOut ? `last out ${formatStamp(lastOut.posted_at ?? lastOut.emailed_at!)}` : "nothing out yet"}
          </span>
        </Link>
        <Link href="/admin/usage" className="admin-card">
          <div className="admin-card__head">
            <span className="label-md">AI cost, 7 days</span>
            <i className="ri-arrow-right-line muted" aria-hidden="true" />
          </div>
          <span className="admin-big">{ai && !ai.anthropicError ? usd(ai.totals.costUsd) : "–"}</span>
          <span className="paragraph-xs muted">{ai ? `${ai.totals.mentions} @dibby${ai.anthropicError ? " · couldn't read Anthropic" : ""}` : "Couldn't load"}</span>
        </Link>
      </section>

      <div className="admin-cols">
        <section className="admin-card" aria-labelledby="week-h">
          <div className="admin-card__head">
            <h2 id="week-h" className="label-lg">This week</h2>
            <Link href="/admin/metrics" className="label-sm">
              Pilot numbers
            </Link>
          </div>
          <div className="metrics-grid">
            <div className="metric">
              <p className="label-sm muted">Plans made</p>
              <p className="metric__value">{plansNow}</p>
              <p className="paragraph-xs muted">{delta(plansNow, plansBefore)}</p>
            </div>
            <div className="metric">
              <p className="label-sm muted">Joined from a link</p>
              <p className="metric__value">{joinsNow}</p>
              <p className="paragraph-xs muted">{delta(joinsNow, joinsBefore)}</p>
            </div>
            <div className="metric">
              <p className="label-sm muted">Link to join, 30 days</p>
              <p className="metric__value">{pct(funnel.linkToJoin)}</p>
              <p className="paragraph-xs muted">
                {funnel.linkToJoin.num} of {funnel.linkToJoin.den} people
              </p>
            </div>
            <div className="metric">
              <p className="label-sm muted">Plans locked, 30 days</p>
              <p className="metric__value">{pct(m.plansLocked)}</p>
              <p className="paragraph-xs muted">
                {m.plansLocked.num} of {m.plansLocked.den} plans
              </p>
            </div>
            <div className="metric">
              <p className="label-sm muted">New accounts, 30 days</p>
              <p className="metric__value">{funnel.accounts.signUp + funnel.accounts.guestClaim}</p>
              <p className="paragraph-xs muted">{funnel.accounts.guestClaim} were guests first</p>
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-6">
          <section className="admin-card" aria-labelledby="asks-h">
            <div className="admin-card__head">
              <h2 id="asks-h" className="label-lg">Most asked for</h2>
              <Link href="/admin/requests" className="label-sm">
                All
              </Link>
            </div>
            {top.length === 0 ? (
              <p className="paragraph-sm muted">No requests yet. Link ideas from the inbox to start counting.</p>
            ) : (
              <div className="admin-list">
                {top.map((r) => (
                  <Link key={r.id} href={`/admin/requests/${r.id}`} className="admin-row">
                    <span className="admin-row__main">
                      <span className="admin-row__title label-sm">{r.title}</span>
                      <span className="paragraph-xs muted">{REQUEST_STATUS_LABEL[r.status]}</span>
                    </span>
                    <span className="admin-row__end label-sm admin-num">{r.people}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {(waiting?.length ?? 0) > 0 && (
            <section className="admin-card" aria-labelledby="wait-h">
              <h2 id="wait-h" className="label-lg">Waiting on you</h2>
              <div className="admin-list">
                {waiting!.slice(0, 5).map((t) => (
                  <Link key={t.id} href={`/admin/inbox/${t.id}`} className="admin-row">
                    <span className="admin-row__main">
                      <span className="admin-row__title label-sm">{t.title}</span>
                      <span className="paragraph-xs muted">{KIND_LABEL[t.kind]}</span>
                    </span>
                    <span className={`admin-row__end paragraph-xs ${hoursSince(t.last_message_at) >= 20 ? "admin-alert" : "muted"}`}>{hoursSince(t.last_message_at)}h</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {(reports?.length ?? 0) > 0 && (
            <section className="admin-card" aria-labelledby="rep-h">
              <h2 id="rep-h" className="label-lg">Reported</h2>
              <div className="admin-list">
                {reports!.slice(0, 5).map((r) => (
                  <Link key={r.id} href="/admin/reports" className="admin-row">
                    <span className="admin-row__main">
                      <span className="admin-row__title label-sm">{reasonLabel(r.reason)}</span>
                      <span className="paragraph-xs muted">{r.kind}</span>
                    </span>
                    <span className={`admin-row__end paragraph-xs ${hoursSince(r.created_at) >= 20 ? "admin-alert" : "muted"}`}>{hoursSince(r.created_at)}h</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
