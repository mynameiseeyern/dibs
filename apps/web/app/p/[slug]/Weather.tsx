import { forecastFor } from "@/lib/weather";
import type { Plan } from "@/lib/store";

/** The forecast as a line on the When card. Nothing until there is one. Streams in. */
export async function WeatherLine({ plan }: { plan: Plan }) {
  const f = await forecastFor(plan);
  if (!f || f.kind === "too-far") return null;
  return (
    <span>
      {f.label}, {f.kind === "hour" ? `${f.tempC}°` : `${f.lowC}–${f.highC}°`}
      <span className="sr-only"> (forecast, may change)</span>
    </span>
  );
}
