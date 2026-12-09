import { apiError, apiJson, apiOrganiser, readBody } from "@/lib/api-auth";
import { changeMemory, crewMemory, MemoryError, setFoodPicks } from "@/lib/crew-memory";
import type { CrewMemory } from "@dibs/shared/crew-memory";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function run(req: Request, fn: (userId: string) => Promise<CrewMemory>) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in again.", 401);
  try {
    return apiJson(await fn(me.id));
  } catch (e) {
    if (e instanceof MemoryError) return apiError(e.message, e.status);
    console.error("[api crews] memory", e);
    return apiError("Couldn't load that. Try again in a sec.", 500);
  }
}

/** `GET`: what Dibby knows about this crew (ARV-100). → `CrewMemory`. */
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return run(req, (userId) => crewMemory(id, userId));
}

/** `POST { action: "remove" | "restore", key }`: anyone in the crew. → `CrewMemory`. */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const body = await readBody(req);
  const action = body.action === "restore" ? "restore" : body.action === "remove" ? "remove" : null;
  if (!action || typeof body.key !== "string") return apiError("Pick something to remove.", 400);
  return run(req, (userId) => changeMemory(id, userId, action, body.key as string));
}

/** `PUT { likes, dislikes }`: your own food picks for this crew. → `CrewMemory`. */
export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const body = await readBody(req);
  return run(req, (userId) => setFoodPicks(id, userId, body));
}
