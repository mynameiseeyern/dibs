import { apiJson, readBody, text } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

/**
 * `POST { stage, message, status?, platform, version? }`: the app couldn't register for push.
 * Nothing is stored; it's only written to the log so a broken registration shows up in Vercel.
 * `stage` is "token" (the phone couldn't get an Expo push token) or "save" (our server said no).
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  console.warn("[push] register failed", {
    stage: body.stage === "save" ? "save" : "token",
    message: text(body.message, 300),
    status: typeof body.status === "number" ? body.status : undefined,
    platform: text(body.platform, 10),
    version: text(body.version, 20),
  });
  return apiJson({ logged: true });
}
