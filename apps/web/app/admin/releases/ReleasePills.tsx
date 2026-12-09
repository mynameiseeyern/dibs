import type { ReleaseRow } from "@/lib/console-store";

/** Where a release has gone, and where it will go. */
export function ReleasePills({ r }: { r: ReleaseRow }) {
  return (
    <>
      {r.thread && <span className={r.posted_at ? "admin-pill admin-pill--on" : "admin-pill"}>{r.posted_at ? "In the app" : "App: not yet"}</span>}
      {r.email && <span className={r.emailed_at ? "admin-pill admin-pill--on" : "admin-pill"}>{r.emailed_at ? "Emailed" : "Email: not yet"}</span>}
      {r.changelog && <span className={r.posted_at || r.emailed_at ? "admin-pill admin-pill--brand" : "admin-pill"}>Changelog</span>}
    </>
  );
}
