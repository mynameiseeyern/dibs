import { notFound } from "next/navigation";
import { isAdmin } from "@/lib/admin-access";
import { inbox } from "@/lib/inbox";

/** A feedback screenshot for /admin/inbox. Same access as the rest of /admin. */
export async function GET(req: Request) {
  if (!(await isAdmin())) notFound();
  const path = new URL(req.url).searchParams.get("path") ?? "";
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png)$/.test(path)) notFound();
  const shot = await inbox.shot(path);
  if (!shot) notFound();
  return new Response(shot.bytes as BodyInit, { headers: { "Content-Type": shot.type, "Cache-Control": "private, no-store" } });
}
