import { forecastFor } from "@/lib/weather";
import type { Plan } from "@/lib/store";

/** The forecast as a line on the When card. Nothing until there is one. Streams in. `icon`: a picture instead of the words, over a scene. */
export async function WeatherLine({ plan, icon = false }: { plan: Plan; icon?: boolean }) {
  const f = await forecastFor(plan);
  if (!f || f.kind === "too-far") return null;
  return (
    <span>
      {icon ? (
        <>
          <i className={f.icon} aria-hidden="true" /> <span className="sr-only">{f.label}, </span>
        </>
      ) : (
        `${f.label}, `
      )}
      {f.kind === "hour" ? `${f.tempC}°` : `${f.lowC}–${f.highC}°`}
      <span className="sr-only"> (forecast, may change)</span>
    </span>
  );
}
