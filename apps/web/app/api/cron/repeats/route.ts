import { runRepeats } from "@/lib/repeats";

// ARV-99: makes the next plan for every repeating crew plan that's due. Called once a day by Vercel
// Cron (apps/web/vercel.json), which sends `Authorization: Bearer $CRON_SECRET`. Nothing else may run it.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not found", { status: 404 });
  try {
    return Response.json(await runRepeats());
  } catch (e) {
    console.error("[repeats]", e);
    return Response.json({ made: [], failed: -1 }, { status: 500 });
  }
}
