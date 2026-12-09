import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Wordmark } from "@/components/Logo";
import { isAdmin } from "@/lib/admin-access";
import { consoleStore } from "@/lib/console-store";
import { inbox } from "@/lib/inbox";
import { store } from "@/lib/store";
import { AdminNav, type NavCounts } from "./AdminNav";
import "./admin.css";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Dibby admin" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const HOUR = 3600 * 1000;
const older = (iso: string | undefined, hours: number) => Boolean(iso && Date.now() - Date.parse(iso) >= hours * HOUR);

/**
 * The admin console's shell: a desktop sidebar around every /admin page, none of the app's
 * chrome. Signed in with an email in METRICS_EMAILS, or it's a plain 404. Each page and action
 * still checks isAdmin() itself: a layout doesn't guard server actions.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) notFound();
  const [waiting, reports, releases] = await Promise.all([
    inbox.listAllThreads({ needsReply: true }).catch(() => []),
    store.listOpenReports().catch(() => []),
    consoleStore.listReleases().catch(() => []),
  ]);
  const counts: NavCounts = {
    needsReply: waiting.length,
    oldReply: waiting.some((t) => older(t.last_message_at, 20)),
    reports: reports.length,
    oldReport: reports.some((r) => older(r.created_at, 20)),
    drafts: releases.filter((r) => !r.posted_at && !r.emailed_at).length,
  };
  return (
    <div className="admin">
      <aside className="admin__side">
        <div className="admin__brand">
          <Wordmark href="/admin" />
          <span className="admin__badge-admin">Admin</span>
        </div>
        <AdminNav counts={counts} />
        <div className="admin__foot">
          <a href="/home" className="paragraph-xs muted">
            Back to the app
          </a>
        </div>
      </aside>
      <div className="admin__main">{children}</div>
    </div>
  );
}
