import "server-only";
import { headers } from "next/headers";
import { regionOf } from "@dibs/shared/pay-methods";

/**
 * Where the person probably is, as a two-letter region: Vercel's IP country, else the browser's
 * language ("en-AU"). Only used to put their usual way to get paid back first. Never stored.
 */
export async function requestRegion(): Promise<string | null> {
  const h = await headers();
  const ip = h.get("x-vercel-ip-country");
  if (ip && /^[A-Z]{2}$/.test(ip)) return ip;
  return regionOf(h.get("accept-language")?.split(",")[0] ?? null);
}
