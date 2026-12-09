import { uploadReceipt } from "@/lib/receipt-routes";

// Reading the photo can take a while.
export const maxDuration = 60;

/** Scan a receipt from the web (ARV-33). The app's is /api/v1/plans/:slug/bills/receipt. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return uploadReceipt(slug, await req.formData().catch(() => null));
}
