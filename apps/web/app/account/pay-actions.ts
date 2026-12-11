"use server";

import { revalidatePath } from "next/cache";
import { currentOrganiser } from "@/lib/auth";
import { missingPay, payFromForm } from "@/lib/pay";
import { rememberPay } from "@/lib/pay-save";
import { store } from "@/lib/store";

/** How people pay you back, from /account. Empty clears it. Bills you've added read it from here. */
export async function savePayAction(_prev: { error?: string; ok?: boolean } | undefined, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const me = await currentOrganiser();
  if (!me) return { error: "Sign in to save how people pay you back." };
  const typed = String(form.get("payid") ?? "");
  const pay = payFromForm(form.get("pay_method"), typed);
  if (!pay && typed.trim()) return { error: missingPay(form.get("pay_method"), typed) };
  const profile = await store.getProfile(me.id).catch(() => null);
  if (!profile) return { error: "Add your name first." };
  try {
    await rememberPay(profile, pay);
  } catch (e) {
    console.error("[account] save pay", me.id, e);
    return { error: "Couldn't save that. Try again in a sec." };
  }
  revalidatePath("/account");
  return { ok: true };
}
