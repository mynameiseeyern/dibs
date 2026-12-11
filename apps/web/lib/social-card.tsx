import "server-only";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { OG, OgMark, ogFonts } from "./og";

/**
 * The image for a release's Instagram post: 1080×1350 (4:5), drawn with next/og like the link
 * previews, then turned into a JPEG (Instagram takes nothing else). The profile grid crops posts to
 * 3:4, so everything that matters sits inside the middle 1012 px.
 */
export const CARD = { width: 1080, height: 1350 } as const;

export async function releaseCard({ title, line, version }: { title: string; line: string; version: string | null }): Promise<Uint8Array> {
  const size = title.length > 34 ? 96 : title.length > 20 ? 112 : 128;
  const png = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: OG.violet, color: OG.white, fontFamily: "Allo", padding: "96px 110px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontFamily: "Allo Title", fontSize: 52, letterSpacing: "-0.04em" }}>
          <OgMark size={72} tile="rgba(255,255,255,0.14)" />
          dibby
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <div style={{ display: "flex", background: OG.lime, color: OG.ink, fontSize: 34, fontWeight: 800, padding: "10px 26px", borderRadius: 999, marginBottom: 40 }}>New in the app</div>
          <div style={{ display: "flex", fontFamily: "Allo Title", fontSize: size, lineHeight: 0.98, letterSpacing: "-0.02em" }}>{title}</div>
          {line && <div style={{ display: "flex", fontSize: 40, lineHeight: 1.3, marginTop: 36, opacity: 0.92 }}>{line}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 32, fontWeight: 600, opacity: 0.85 }}>
          <span>{version ? `Version ${version}` : "Free on iPhone"}</span>
          <span>dibby.social</span>
        </div>
      </div>
    ),
    { ...CARD, fonts: await ogFonts() },
  );
  const bytes = Buffer.from(await png.arrayBuffer());
  return new Uint8Array(await sharp(bytes).flatten({ background: OG.violet }).jpeg({ quality: 90, chromaSubsampling: "4:4:4" }).toBuffer());
}
