"use client";

import { useEffect, useState } from "react";
import { WIND_ADVICE } from "@/config/clubData";
import { compass16 } from "@/lib/geo";
import { fmtClock } from "@/lib/time";
import { fetchWind, windLevel, type Wind, type WindLevel } from "@/lib/weather";

const STYLE: Record<WindLevel, string> = {
  green: "bg-sea-green text-black",
  amber: "bg-sea-amber text-black",
  red: "bg-sea-red text-white",
};

const REFRESH_MS = 10 * 60_000;

export default function WeatherBanner() {
  const [wind, setWind] = useState<Wind | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const w = await fetchWind();
        if (!alive) return;
        setWind(w);
        setFailed(false);
      } catch {
        if (alive) setFailed(true);
      }
    };
    void load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (!wind) {
    return (
      <section className="rounded-2xl border-2 border-line bg-panel p-4 text-lg text-neutral-300">
        {failed
          ? "Live wind unavailable — check conditions yourself before launching."
          : "Checking live wind at Barry Harbour…"}
      </section>
    );
  }

  const level = windLevel(wind.gustKt);
  const ahead = wind.next3hMaxGustKt;
  const aheadLevel = ahead == null ? null : windLevel(ahead);

  return (
    <section aria-live="polite" className={`rounded-2xl p-4 ${STYLE[level]}`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-3xl font-black tracking-tight">{level.toUpperCase()}</p>
        <p className="tnum text-right text-lg font-bold">
          Gusts {Math.round(wind.gustKt)} kt
        </p>
      </div>
      <p className="mt-1 text-lg font-semibold">{WIND_ADVICE[level]}</p>
      <p className="tnum mt-2 text-base font-medium opacity-90">
        Wind {Math.round(wind.speedKt)} kt from {compass16(wind.directionDeg)} · updated {fmtClock(wind.validAt)}
      </p>
      {ahead != null && aheadLevel && (
        <p className="tnum mt-1 text-base font-bold">
          Next 3 h: gusts up to {Math.round(ahead)} kt
          {aheadLevel !== level ? ` (${aheadLevel.toUpperCase()})` : ""}
        </p>
      )}
      <p className="mt-2 text-xs font-medium opacity-80">
        Advisory only — model data from Open-Meteo.com, not an observation. The cox makes the call.
      </p>
    </section>
  );
}
