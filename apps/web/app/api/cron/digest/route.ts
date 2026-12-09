import { sendDigest } from "@/lib/digest";

// ARV-125: the morning digest of what's waiting on Ee. Called once a day by Vercel Cron
// (apps/web/vercel.json), which sends `Authorization: Bearer $CRON_SECRET`. Nothing else may run it.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not found", { status: 404 });
  try {
    return Response.json(await sendDigest());
  } catch (e) {
    console.error("[digest]", e);
    return Response.json({ sent: false, reason: "failed" }, { status: 500 });
  }
}
