import { forApp } from "@/lib/api-plan";
import { receiptPhoto } from "@/lib/receipt-routes";

export const dynamic = "force-dynamic";

/** A receipt's photo for the app (ARV-33), with its sign-in. Who can see it: lib/receipt-routes.ts. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return forApp(req, () => receiptPhoto(slug, id));
}
