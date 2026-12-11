import { runSocial } from "@/lib/social";

// Instagram for @dibby.social: drafts a post for each new release, refreshes the token, and
// publishes approved posts that are due. Called once a day by Vercel Cron (apps/web/vercel.json),
// which sends `Authorization: Bearer $CRON_SECRET`. Nothing else may run it.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not found", { status: 404 });
  try {
    return Response.json(await runSocial());
  } catch (e) {
    console.error("[social]", e);
    return Response.json({ failed: -1 }, { status: 500 });
  }
}
