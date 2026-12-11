"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/admin-access";
import { setRequestShown } from "@/lib/community";
import { consoleStore } from "@/lib/console-store";

/** Puts a request up for votes in everyone's Updates, or takes it down (its votes are kept). */
export async function showForVotes(id: string, shown: boolean): Promise<void> {
  if (!(await isAdmin())) throw new Error("Not allowed");
  if (!(await consoleStore.getRequest(id))) return;
  await setRequestShown(id, shown);
  revalidatePath("/admin/requests");
  revalidatePath(`/admin/requests/${id}`);
  revalidatePath("/inbox");
}
