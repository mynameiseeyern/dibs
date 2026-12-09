import { apiError, apiJson, apiOrganiser } from "@/lib/api-auth";
import { crewCalendarLink } from "@/lib/crew-calendar";
import { crewDetail } from "@/lib/crew-ops";

export const dynamic = "force-dynamic";

/** `POST`: a new calendar link for this crew; your old one stops working (ARV-101). → `CrewDetail`. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in again.", 401);
  const { id } = await params;
  try {
    if (!(await crewCalendarLink(id, me.id, { reset: true }))) return apiError("Couldn't find that crew.", 404);
    const detail = await crewDetail(id, me.id);
    return detail ? apiJson(detail) : apiError("Couldn't find that crew.", 404);
  } catch (e) {
    console.error("[api crews] calendar reset", id, e);
    return apiError("Couldn't reset the link. Try again in a sec.", 500);
  }
}
