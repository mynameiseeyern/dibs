"use client";

// A painted scene with Dibby in it, behind the lit card (the app's components/dibby/plan-scene.tsx).
// The drawing comes from @dibs/shared/scene-art, the same one the app draws. It fills its parent,
// which is 358 by 300 at any width. Just a picture: the card's words say everything.

import { useMemo } from "react";
import { POSES, SCENE_H, SCENE_W, sceneArt } from "@dibs/shared/scene-art";
import type { PlanScene as Scene } from "@dibs/shared/scenes";
import { scenePaints } from "@dibs/ui/scene-paints";

export const sceneColours = (scene: Scene) => {
  const { bg, text } = sceneArt(scene, scenePaints);
  return { background: bg, color: text };
};

/** `pop`: Dibby springs up and each person's thing arrives, once, when the page opens. */
export function PlanScene({ scene: { id, sky, going, over }, pop = false }: { scene: Scene; pop?: boolean }) {
  const art = useMemo(() => sceneArt({ id, sky, going, over }, scenePaints, { pop }), [id, sky, going, over, pop]);
  const d = art.dibby;
  // Only our own drawing and numbers in these strings (scene-art.ts), nothing anyone typed.
  const layer = (html: string) => <svg viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} dangerouslySetInnerHTML={{ __html: html }} />;
  return (
    <span className={`plan-scene${pop ? " plan-scene--pop" : ""}`} style={{ background: art.bg }} aria-hidden="true">
      {layer(art.back)}
      <span className="plan-scene__dibby" style={{ left: `${(d.x / SCENE_W) * 100}%`, top: `${(d.y / SCENE_H) * 100}%`, width: `${(d.w / SCENE_W) * 100}%`, aspectRatio: POSES[d.pose] }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/dibby/scenes/${d.pose}.webp`} alt="" loading={pop ? "eager" : "lazy"} />
      </span>
      {art.front && layer(art.front)}
    </span>
  );
}
