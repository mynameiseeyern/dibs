"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavCounts {
  needsReply: number;
  oldReply: boolean;
  reports: number;
  oldReport: boolean;
  drafts: number;
}

const GROUPS: { label: string; links: { href: string; label: string; icon: string; count?: (c: NavCounts) => [number, boolean] | null }[] }[] = [
  {
    label: "",
    links: [{ href: "/admin", label: "Overview", icon: "ri-dashboard-line" }],
  },
  {
    label: "People",
    links: [
      { href: "/admin/inbox", label: "Inbox", icon: "ri-inbox-line", count: (c) => [c.needsReply, c.oldReply] },
      { href: "/admin/requests", label: "Feature requests", icon: "ri-lightbulb-line" },
      { href: "/admin/reports", label: "Reports", icon: "ri-flag-line", count: (c) => [c.reports, c.oldReport] },
    ],
  },
  {
    label: "In public",
    links: [
      { href: "/admin/releases", label: "Releases", icon: "ri-megaphone-line", count: (c) => [c.drafts, false] },
      { href: "/admin/social", label: "Instagram", icon: "ri-instagram-line" },
      { href: "/changelog", label: "Changelog", icon: "ri-external-link-line" },
    ],
  },
  {
    label: "Numbers",
    links: [
      { href: "/admin/metrics", label: "Pilot numbers", icon: "ri-line-chart-line" },
      { href: "/admin/usage", label: "AI cost", icon: "ri-sparkling-line" },
    ],
  },
];

/** The admin's sidebar (a scrolling row on a phone). */
export function AdminNav({ counts }: { counts: NavCounts }) {
  const path = usePathname();
  const current = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`));
  return (
    <nav className="admin__nav" aria-label="Admin">
      {GROUPS.map((g) => (
        <div key={g.label || "top"} className="contents">
          {g.label && <p className="admin__group">{g.label}</p>}
          {g.links.map((l) => {
            const c = l.count?.(counts);
            return (
              <Link key={l.href} href={l.href} className="admin__link label-sm" aria-current={current(l.href) ? "page" : undefined} target={l.href.startsWith("/admin") ? undefined : "_blank"}>
                <i className={`ri ${l.icon}`} aria-hidden="true" />
                {l.label}
                {c && c[0] > 0 && <span className={c[1] ? "admin__count admin__count--alert" : "admin__count"}>{c[0]}</span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
