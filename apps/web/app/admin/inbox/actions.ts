"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/admin-access";
import { InboxError, setStatus, teamReply, updateThreadAdmin } from "@/lib/inbox-ops";

async function gate() {
  if (!(await isAdmin())) throw new Error("Not allowed");
}

type Result = { error?: string; ok?: boolean };

function done(id: string): Result {
  revalidatePath("/admin/inbox");
  revalidatePath(`/admin/inbox/${id}`);
  return { ok: true };
}

const fail = (e: unknown): Result => {
  if (e instanceof InboxError) return { error: e.message };
  throw e;
};

/** A reply from the team: pushes to their phone and clears Needs reply. */
export async function reply(id: string, _prev: Result, form: FormData): Promise<Result> {
  await gate();
  try {
    await teamReply(id, form.get("body"));
    return done(id);
  } catch (e) {
    return fail(e);
  }
}

/** Moves the status they see, with a line in their thread and a push. */
export async function move(id: string, form: FormData): Promise<void> {
  await gate();
  const fixedIn = String(form.get("fixed_in") ?? "") || null;
  await setStatus(id, form.get("status"), fixedIn);
  done(id);
}

/** Ee's own flags: needs reply, tag, title. */
export async function flag(id: string, form: FormData): Promise<void> {
  await gate();
  await updateThreadAdmin(id, {
    needs_reply: form.has("needs_reply") ? form.get("needs_reply") === "true" : undefined,
    tag: form.has("tag") ? String(form.get("tag") ?? "") : undefined,
    title: form.has("title") ? String(form.get("title") ?? "") : undefined,
  });
  done(id);
}
