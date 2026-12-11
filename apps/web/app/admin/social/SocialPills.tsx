import { kindFor, SOCIAL_STATUS_LABEL } from "@dibs/shared/social";
import type { SocialPost } from "@/lib/social-store";

const KIND = { image: "Photo", reel: "Reel", carousel: "Carousel" } as const;

/** What a post is and where it's at. */
export function SocialPills({ p }: { p: SocialPost }) {
  const kind = kindFor(p.media);
  const tone = p.status === "posted" ? "admin-pill admin-pill--on" : p.status === "approved" || p.status === "publishing" ? "admin-pill admin-pill--brand" : p.status === "failed" ? "admin-pill admin-alert" : "admin-pill";
  return (
    <>
      {kind && <span className="admin-pill">{KIND[kind]}</span>}
      {p.release_id && <span className="admin-pill">From a release</span>}
      <span className={tone}>{SOCIAL_STATUS_LABEL[p.status]}</span>
    </>
  );
}
