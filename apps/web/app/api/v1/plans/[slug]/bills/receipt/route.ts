import { forApp } from "@/lib/api-plan";
import { uploadReceipt } from "@/lib/receipt-routes";

export const dynamic = "force-dynamic";
// Reading the photo can take a while.
export const maxDuration = 60;

/**
 * `POST` multipart: scan a receipt from the app (ARV-33). `photo` (JPEG), `title`, `payid` (if they
 * have none), `ai_consent=1` to let Dibby read it. → `{ id, read }`, or `{ error }`.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const form = await req.formData().catch(() => null);
  return forApp(req, () => uploadReceipt(slug, form));
}
