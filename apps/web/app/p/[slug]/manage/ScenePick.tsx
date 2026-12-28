"use client";

// Edit plan's scene picker: every scene as a small picture, with this plan's sky and crew in it.
// Match the plan is the default (scenes.ts picks one from the kind and the title). Saves as you tap.

import { useOptimistic, useTransition } from "react";
import { matchScene, SCENES, sceneLabel, skyAt, type SceneId } from "@dibs/shared/scenes";
import { toast } from "@/components/ui/toast";
import { PlanScene } from "../PlanScene";

export function ScenePick({ value, category, title, startsAt, going, save }: { value: string | null; category: string | null; title: string; startsAt: string | null; going: number; save: (v: string) => Promise<{ error?: string }> }) {
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(value ?? "");
  const match = matchScene(category, title);
  const look = (id: SceneId) => ({ id, sky: skyAt(startsAt), going: Math.max(going, 3), over: false });
  const options: { value: string; id: SceneId; label: string; note?: string }[] = [
    { value: "", id: match, label: "Match the plan", note: `${sceneLabel(match)} right now` },
    ...SCENES.map((s) => ({ value: s.id, id: s.id, label: s.label })),
  ];
  return (
    <div className="scene-pick" role="radiogroup" aria-label="Scene" aria-busy={pending}>
      {options.map((o) => (
        <label key={o.value} className={o.value ? "" : "scene-pick__match"}>
          <input
            type="radio"
            name="scene"
            className="sr-only"
            checked={shown === o.value}
            onChange={() =>
              start(async () => {
                setShown(o.value);
                const r = await save(o.value);
                if (r.error) toast.error(r.error);
              })
            }
          />
          <span className="scene-pick__art">
            <PlanScene scene={look(o.id)} />
          </span>
          <span className="scene-pick__label label-sm">
            <span>
              {o.label}
              {o.note && <small>{o.note}</small>}
            </span>
            {shown === o.value && <i className="ri-check-line db-icon" aria-hidden="true" />}
          </span>
        </label>
      ))}
    </div>
  );
}
