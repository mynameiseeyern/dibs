"use client";

// A place, full screen on a phone (a tall centred panel from 768px): what opens when you tap a
// place on the vote, or View on one of Dibby's place tiles. Laid out like a curated travel guide
// rather than a map listing: the photos edge to edge, the name big, one quiet line under it, then
// the details as labelled rows. The actions float in a bar at the bottom (the thing you came to do
// first, then Directions, Website or Call, Share). The app's version is
// apps/mobile/components/dibby/place-page.tsx: change both.
//
// The details are Google's, loaded by the server (placeDetails, the same `?full=1` the app uses)
// only once the page opens, since each load is billed, and only for places on this plan. Nothing
// but the place ID is kept (Places terms). A place typed in shows its name and address instead.
//
// Motion: the photos drift up at half speed as you scroll, a compact bar with the name fades in
// once the big name has gone, and the action bar rises in. Reduced motion: it simply scrolls.

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { PlaceInfo } from "@dibs/shared/api";
import { placeDetails } from "@/app/p/[slug]/place-actions";
import { cn } from "@/utils/cn";
import { isGooglePlaceId } from "./GoogleMaps";
import { mapsUrl } from "./PlaceCard";

export type PlaceAction = { label: string; icon?: string; onClick: () => void };

/** "Newtown" out of "123 King St, Newtown NSW 2042", or null when it isn't that shape. */
export function suburbOf(address: string | null | undefined): string | null {
  if (!address) return null;
  const part = address.split(",").map((s) => s.trim()).find((s) => /\b(NSW|VIC|QLD|SA|WA|TAS|ACT|NT)\b/.test(s));
  return part?.replace(/\s*\b(NSW|VIC|QLD|SA|WA|TAS|ACT|NT)\b.*$/, "").trim() || null;
}

/** The one quiet line under the name: "Newtown · $$ · ★ 4.5 (1,203)". */
function descriptor(place: PlaceInfo | null, address: string | null): string | null {
  const parts = [
    suburbOf(place?.address ?? address),
    place?.price ? "$".repeat(place.price) : null,
    place?.rating ? `★ ${place.rating.toFixed(1)}${place.ratings ? ` (${place.ratings.toLocaleString("en-AU")})` : ""}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

// Loaded once per page view: opening the same place again doesn't bill again.
const cache = new Map<string, Promise<PlaceInfo | null>>();
function load(slug: string, placeId: string) {
  let hit = cache.get(placeId);
  if (!hit) {
    hit = placeDetails(slug, placeId).catch(() => null);
    hit.then((p) => !p && cache.delete(placeId));
    cache.set(placeId, hit);
  }
  return hit;
}

export function PlaceDetailsSheet({
  place,
  onClose,
  action = null,
}: {
  place: { placeId: string | null; name: string; address?: string | null } | null;
  onClose: () => void;
  /** "Vote for this", say: it leads the action bar. */
  action?: PlaceAction | null;
}) {
  return (
    <DialogPrimitive.Root open={Boolean(place)} onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // Focus the page itself rather than ringing the close button on open.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          className={cn(
            "fixed inset-0 z-50 flex flex-col overflow-hidden bg-bg-white-0 outline-none",
            "md:inset-auto md:left-1/2 md:top-1/2 md:h-[min(92dvh,860px)] md:w-[560px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-lg md:shadow-custom-lg",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom-8 data-[state=closed]:slide-out-to-bottom-8 data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
            "duration-300 ease-out motion-reduce:animate-none"
          )}
        >
          {place ? <PlacePage key={place.placeId ?? place.name} place={place} action={action} /> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function PlacePage({ place: asked, action }: { place: { placeId: string | null; name: string; address?: string | null }; action: PlaceAction | null }) {
  const { slug } = useParams<{ slug: string }>();
  const google = isGooglePlaceId(asked.placeId) ? asked.placeId : null;
  const [place, setPlace] = useState<PlaceInfo | null>(null);
  const [loading, setLoading] = useState(Boolean(google && slug));
  useEffect(() => {
    if (!google || !slug) return;
    let live = true;
    load(slug, google).then((p) => {
      if (!live) return;
      setPlace(p);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [google, slug]);

  const title = place?.name ?? asked.name;
  const address = asked.address ?? null;
  const where = place?.address ?? address;
  const photos = place?.photos?.length ? place.photos : place?.photo ? [place.photo] : [];
  const maps = place?.maps_url ?? (google ? mapsUrl(google, asked.name) : where || asked.name ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where ?? asked.name)}` : null);
  const line = descriptor(place, address);

  // Scroll: the photos drift at half speed and the compact bar fades in. Straight onto the
  // elements, so a scroll never re-renders the page.
  const scroller = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const y = el.scrollTop;
      const h = hero.current?.offsetHeight ?? 0;
      // Where the big name's bottom sits in the scroll, less the compact bar's height.
      const under = heading.current ? heading.current.getBoundingClientRect().bottom - el.getBoundingClientRect().top + y - 56 : h;
      if (hero.current && !still) hero.current.style.transform = `translate3d(0, ${Math.max(0, y) * 0.5}px, 0)`;
      if (bar.current) {
        const t = Math.min(1, Math.max(0, (y - under + 20) / 40));
        bar.current.style.opacity = String(t);
        bar.current.toggleAttribute("inert", t < 0.5);
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    paint();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const tiles: Tile[] = [];
  if (action) tiles.push({ icon: action.icon ?? "ri-check-line", label: action.label, onClick: action.onClick, lead: true });
  if (maps) tiles.push({ icon: "ri-direction-line", label: "Directions", href: maps });
  if (place?.website) tiles.push({ icon: "ri-global-line", label: "Website", href: place.website });
  else if (place?.phone) tiles.push({ icon: "ri-phone-line", label: "Call", href: `tel:${place.phone.replace(/\s/g, "")}` });
  if (maps) tiles.push({ icon: "ri-share-forward-line", label: "Share", onClick: () => share(title, maps) });

  return (
    <>
      <div ref={scroller} className="relative flex-1 overflow-y-auto overscroll-contain" style={{ paddingBottom: tiles.length ? "calc(112px + env(safe-area-inset-bottom))" : 32 }}>
        <div className={cn("relative overflow-hidden", google ? "h-[min(105vw,52dvh)] md:h-[340px]" : "h-40")}>
          <div ref={hero} className="h-full will-change-transform">
            <Hero photos={photos} loading={loading} />
          </div>
        </div>

        <div className="relative flex flex-col gap-7 bg-bg-white-0 px-4 pt-5">
          <div className="flex flex-col gap-2">
            {place?.kind ? <p className="subheading-xs uppercase text-text-soft-400">{place.kind}</p> : null}
            <DialogPrimitive.Title asChild>
              <h2 ref={heading} className="title-h3 text-text-strong-950">
                {title}
              </h2>
            </DialogPrimitive.Title>
            {line ? <p className="paragraph-md text-text-sub-600">{line}</p> : null}
            {place?.open_now != null ? (
              <p className={cn("label-sm flex items-center gap-1.5 pt-0.5", place.open_now ? "text-success-base" : "text-error-base")}>
                <span aria-hidden="true" className={cn("size-2 rounded-full", place.open_now ? "bg-success-base" : "bg-error-base")} />
                {place.open_now ? "Open now" : "Closed now"}
              </p>
            ) : null}
          </div>

          {place?.summary ? <p className="paragraph-lg text-text-strong-950">{place.summary}</p> : null}

          {loading ? <p className="paragraph-sm muted">Loading photos and reviews…</p> : null}
          {google && !loading && !place ? <p className="paragraph-sm muted">Couldn&rsquo;t load the details just then. Directions still work.</p> : null}

          <dl className="flex flex-col">
            {place?.hours?.length ? (
              <Section label="Hours" first>
                <Hours lines={place.hours} />
              </Section>
            ) : null}
            {where ? (
              <Section label="Address" first={!place?.hours?.length}>
                {maps ? <Link href={maps}>{where}</Link> : <span className="paragraph-md text-text-strong-950">{where}</span>}
              </Section>
            ) : null}
            {place?.phone ? (
              <Section label="Phone">
                <Link href={`tel:${place.phone.replace(/\s/g, "")}`}>{place.phone}</Link>
              </Section>
            ) : null}
            {place?.website ? (
              <Section label="Website">
                <Link href={place.website}>{place.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</Link>
              </Section>
            ) : null}
          </dl>

          {place?.reviews?.length ? (
            <section className="flex flex-col gap-4" aria-labelledby="place-reviews">
              <h3 id="place-reviews" className="subheading-xs uppercase text-text-soft-400">
                What people say
              </h3>
              {place.reviews.map((r, i) => (
                <figure key={i} className="flex flex-col gap-1.5">
                  <blockquote className="paragraph-md line-clamp-5 text-text-strong-950">{r.text}</blockquote>
                  <figcaption className="paragraph-xs text-text-sub-600">
                    {[r.author, r.rating ? `${"★".repeat(Math.round(r.rating))}${"☆".repeat(5 - Math.round(r.rating))}` : null, r.when].filter(Boolean).join(" · ")}
                  </figcaption>
                </figure>
              ))}
            </section>
          ) : null}

          {place ? <p className="paragraph-xs text-text-soft-400">From Google Maps</p> : null}
        </div>
      </div>

      {/* The compact bar, once the big name has scrolled away. */}
      <div ref={bar} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 flex h-[calc(56px+env(safe-area-inset-top))] items-center justify-center border-b pt-[env(safe-area-inset-top)] border-stroke-soft-200 bg-bg-white-0 px-16 opacity-0 transition-opacity duration-150">
        <span className="label-lg truncate text-text-strong-950">{title}</span>
      </div>

      <DialogPrimitive.Close asChild>
        <button
          type="button"
          aria-label="Close"
          className="absolute left-4 top-[calc(8px+env(safe-area-inset-top))] grid size-10 place-items-center rounded-full bg-bg-white-0 text-text-strong-950 shadow-regular-xs outline-none transition-transform hover:bg-bg-weak-50 focus-visible:ring-2 focus-visible:ring-primary-base active:scale-95"
        >
          <i className="ri-close-line text-[22px] leading-none" aria-hidden="true" />
        </button>
      </DialogPrimitive.Close>

      {tiles.length ? <ActionBar tiles={tiles} /> : null}
    </>
  );
}

async function share(title: string, url: string) {
  try {
    if (navigator.share) await navigator.share({ title, url });
    else await navigator.clipboard.writeText(`${title}\n${url}`);
  } catch {
    // Closing the share sheet is fine.
  }
}

/** The photos, edge to edge, swiped sideways with dots, and who took the one you're on. */
function Hero({ photos, loading }: { photos: { uri: string; by: string | null }[]; loading: boolean }) {
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  if (!photos.length)
    return (
      <div className={cn("grid h-full place-items-center bg-bg-weak-50", loading && "animate-pulse motion-reduce:animate-none")}>
        {loading ? null : <i className="ri-map-pin-2-line text-[36px] leading-none text-primary-base" aria-hidden="true" />}
      </div>
    );
  const by = photos[Math.min(at, photos.length - 1)]?.by;
  return (
    <div className="relative h-full bg-bg-weak-50">
      <div
        ref={strip}
        className="flex h-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        aria-roledescription="carousel"
        aria-label="Photos"
      >
        {photos.map((p, i) => (
          // Short-lived Google URLs: next/image would cache and resize them, which Places doesn't allow.
          // eslint-disable-next-line @next/next/no-img-element
          <img key={p.uri} src={p.uri} alt={`Photo ${i + 1} of ${photos.length}`} className="h-full w-full flex-none snap-center object-cover" loading={i === 0 ? "eager" : "lazy"} />
        ))}
      </div>
      {photos.length > 1 ? (
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {photos.map((p, i) => (
            <button
              key={p.uri}
              type="button"
              aria-label={`Photo ${i + 1}`}
              aria-current={i === at || undefined}
              onClick={() => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: "smooth" })}
              className={cn("h-1.5 rounded-full bg-static-white transition-all duration-200 motion-reduce:transition-none", i === at ? "w-4 opacity-100" : "w-1.5 opacity-55")}
            />
          ))}
        </div>
      ) : null}
      {by ? <p className="paragraph-xs absolute right-3 top-3 max-w-[60%] truncate text-static-white [text-shadow:0_1px_4px_rgb(0_0_0/0.5)]">Photo: {by}</p> : null}
    </div>
  );
}

/** A labelled row, the way a guidebook lists the details: small caps label, then the value. */
function Section({ label, first, children }: { label: string; first?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-1.5 py-4", !first && "border-t border-stroke-soft-200")}>
      <dt className="subheading-xs uppercase text-text-soft-400">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Link({ href, children }: { href: string; children: React.ReactNode }) {
  const outside = href.startsWith("http");
  return (
    <a href={href} target={outside ? "_blank" : undefined} rel={outside ? "noreferrer" : undefined} className="paragraph-md break-words text-primary-dark underline-offset-2 hover:underline">
      {children}
    </a>
  );
}

/** Today's hours, tap for the week. Google's lines start Monday; JS days start Sunday. */
function Hours({ lines }: { lines: string[] }) {
  const [open, setOpen] = useState(false);
  const today = lines[(new Date().getDay() + 6) % 7] ?? lines[0];
  return (
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-start gap-2 text-left">
      <span className="flex flex-1 flex-col gap-1">
        {(open ? lines : [today]).map((l) => {
          const [day, ...rest] = l.split(": ");
          return (
            <span key={l} className={cn("paragraph-md flex gap-3", l === today ? "text-text-strong-950" : "text-text-sub-600")}>
              <span className="w-24 flex-none">{rest.length ? day : ""}</span>
              <span className="flex-1">{rest.length ? rest.join(": ") : l}</span>
            </span>
          );
        })}
      </span>
      <i className={cn("text-[20px] leading-[26px] text-text-sub-600", open ? "ri-arrow-up-s-line" : "ri-arrow-down-s-line")} aria-hidden="true" />
      <span className="sr-only">{open ? "Show today only" : "Show the whole week"}</span>
    </button>
  );
}

type Tile = { icon: string; label: string; lead?: boolean } & ({ href: string; onClick?: never } | { onClick: () => void; href?: never });

/** The floating bar: up to four tiles, icon over label. The lead tile (your vote) is violet. */
function ActionBar({ tiles }: { tiles: Tile[] }) {
  const tile = (lead?: boolean) =>
    cn(
      "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 transition-[opacity,transform] active:scale-[0.97] active:opacity-80",
      lead ? "bg-primary-base text-static-white" : "text-text-white-0 hover:bg-bg-surface-800"
    );
  return (
    <div
      className="absolute inset-x-4 flex gap-1.5 rounded-lg bg-bg-strong-950 p-1.5 shadow-custom-md animate-in fade-in-0 slide-in-from-bottom-4 duration-300 delay-150 fill-mode-both motion-reduce:animate-none"
      style={{ bottom: "max(12px, env(safe-area-inset-bottom))" }}
    >
      {tiles.slice(0, 4).map((t) => {
        const inner = (
          <>
            <i className={cn(t.icon, "text-[20px] leading-none")} aria-hidden="true" />
            <span className="label-xs truncate">{t.label}</span>
          </>
        );
        return t.href ? (
          <a key={t.label} href={t.href} target={t.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={tile(t.lead)}>
            {inner}
          </a>
        ) : (
          <button key={t.label} type="button" onClick={t.onClick} className={tile(t.lead)}>
            {inner}
          </button>
        );
      })}
    </div>
  );
}
