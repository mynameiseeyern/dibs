import { apiError, apiJson, apiOrganiser } from "@/lib/api-auth";
import { crewHistory } from "@/lib/crew-history";

export const dynamic = "force-dynamic";

/** `GET`: the crew's stats and every place it's been (ARV-102, ARV-103). → `CrewHistory`. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in again.", 401);
  const { id } = await params;
  try {
    const history = await crewHistory(id, me.id);
    return history ? apiJson(history) : apiError("Couldn't find that crew.", 404);
  } catch (e) {
    console.error("[api crews] history", id, e);
    return apiError("Couldn't load that. Try again in a sec.", 500);
  }
}
