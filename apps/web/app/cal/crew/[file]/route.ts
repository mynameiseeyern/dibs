import { crewFeed } from "@/lib/crew-calendar";

export const dynamic = "force-dynamic";

/**
 * A crew's calendar subscription (/cal/crew/<token>.ics, ARV-101). Calendar apps fetch it with
 * no session, so the token is the only key: unknown, reset, or no longer in the crew is a 404.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const token = /^([A-Za-z0-9_-]{20,64})\.ics$/.exec(file)?.[1];
  const ics = token ? await crewFeed(token) : null;
  if (!ics) return new Response("Not found", { status: 404 });
  return new Response(ics, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="dibby-crew.ics"',
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}
