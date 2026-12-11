import { apiError, apiJson, apiOrganiser, readBody } from "@/lib/api-auth";
import { missingPay, payFromForm } from "@/lib/pay";
import { rememberPay, savedPay } from "@/lib/pay-save";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * `PUT { method, value }`: how people pay them back, from You in the app (the web's is
 * `savePayAction`). An empty `value` clears it. Returns `{ pay }`.
 */
export async function PUT(req: Request) {
  const me = await apiOrganiser(req);
  if (!me) return apiError("Sign in again.", 401);
  const body = await readBody(req);
  const typed = typeof body.value === "string" ? body.value : "";
  const pay = payFromForm(body.method, typed);
  if (!pay && typed.trim()) return apiError(missingPay(body.method, typed), 400);
  const profile = await store.getProfile(me.id).catch(() => null);
  if (!profile) return apiError("Add your name first.", 400);
  try {
    await rememberPay(profile, pay);
  } catch (e) {
    console.error("[api me pay]", me.id, e);
    return apiError("Couldn't save that. Try again in a sec.", 500);
  }
  return apiJson({ pay: savedPay({ ...profile, payid: pay }) });
}
