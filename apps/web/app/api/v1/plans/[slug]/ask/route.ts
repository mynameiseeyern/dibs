import { apiError, apiJson, readBody } from "@/lib/api-auth";
import { forApp } from "@/lib/api-plan";
import { readCoords } from "@/lib/api-create-plan";
import { ask, askMenu } from "@/lib/ask-dibby";

export const dynamic = "force-dynamic";

/** `GET`: what the ask screen offers for this plan (P-ARV-8). `?v=2` adds the ARV-166 requests. → `AskDibbyMenu`. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return forApp(req, async () => {
    const menu = await askMenu(slug, { v2: new URL(req.url).searchParams.get("v") === "2" });
    return menu ? apiJson(menu) : apiError("This plan doesn't exist any more.", 404);
  });
}

/**
 * `POST { kind, text?, refines?, skip?, area?, near?, ai_consent }`: one request to Dibby. Nothing
 * is posted: the answer comes back for the screen. `ai_consent: true` or it's refused. → `AskDibbyAnswer`.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = await readBody(req);
  return forApp(req, async () => {
    const out = await ask(slug, { ...body, kind: body.kind, near: readCoords(body.near) });
    return "error" in out ? apiError(out.error, out.status) : apiJson(out);
  });
}
