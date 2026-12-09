import { receiptPhoto } from "@/lib/receipt-routes";

/** A receipt's photo on the web (ARV-33). Who can see it: lib/receipt-routes.ts. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return receiptPhoto(slug, id);
}
