import { NextResponse } from "next/server";
import { currentOrganiser } from "@/lib/auth";
import { InboxError, ownShot, saveShot } from "@/lib/inbox-ops";

// Feedback screenshots for the web inbox, signed in by cookie (the app uses /api/v1/inbox/shots).
// One per request, so each stays well under Vercel's 4.5MB body limit.

/** One of your own screenshots. Anyone else's is the same as a missing one. */
export async function GET(req: Request) {
  const me = await currentOrganiser();
  const shot = me
    ? await ownShot(me.id, new URL(req.url).searchParams.get("path") ?? "")
    : null;
  if (!shot) return new Response("Not found", { status: 404 });
  return new Response(shot.bytes as BodyInit, {
    headers: {
      "Content-Type": shot.type,
      "Cache-Control": "private, max-age=3600",
    },
  });
}

/** Upload one (multipart field `photo`). Returns its path, which the message then carries. */
export async function POST(req: Request) {
  const me = await currentOrganiser();
  if (!me)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const form = await req.formData();
    const path = await saveShot(me.id, form.get("photo"));
    return NextResponse.json({ path });
  } catch (e) {
    if (e instanceof InboxError)
      return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json(
      { error: "Couldn't upload that. Try again." },
      { status: 400 },
    );
  }
}
