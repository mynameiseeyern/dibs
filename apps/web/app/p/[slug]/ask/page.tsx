import { notFound } from "next/navigation";
import { askKindOf } from "@dibs/shared/ask-dibby";
import { askMenu } from "@/lib/ask-dibby";
import { GoogleMaps } from "@/components/maps/GoogleMaps";
import { AskFlow } from "./AskFlow";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ask Dibby", robots: { index: false } };

/** Ask Dibby (P-ARV-8): one request, one answer, full screen. `?text=` comes from @dibby in the chat; `?kind=` (from the vote or the plan) runs that request straight away. */
export default async function AskPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ text?: string; kind?: string }> }) {
  const { slug } = await params;
  const { text, kind } = await searchParams;
  const menu = await askMenu(slug, { v2: true });
  if (!menu) notFound();
  return (
    <main className="page">
      <GoogleMaps>
        <AskFlow slug={slug} menu={menu} initialText={typeof text === "string" ? text.slice(0, 300) : ""} start={askKindOf(kind)} />
      </GoogleMaps>
    </main>
  );
}
