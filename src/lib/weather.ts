import { CLUB, WIND_LIMITS } from "@/config/clubData";

export type WindLevel = "green" | "amber" | "red";

export interface Wind {
  speedKt: number;
  gustKt: number;
  directionDeg: number;
  /** When Open-Meteo's model value applies (ms). */
  validAt: number;
  /** Highest forecast gust over the next 3 hours, if available. */
  next3hMaxGustKt: number | null;
}

export function windLevel(gustKt: number): WindLevel {
  if (gustKt > WIND_LIMITS.redAboveKt) return "red";
  if (gustKt >= WIND_LIMITS.amberFromKt) return "amber";
  return "green";
}

interface OpenMeteoResponse {
  current?: { time: string; wind_speed_10m: number; wind_gusts_10m: number; wind_direction_10m: number };
  hourly?: { time: string[]; wind_gusts_10m: (number | null)[] };
}

/** Free Open-Meteo API, no key. Knots are requested directly (wind_speed_unit=kn). Times are GMT. */
export async function fetchWind(): Promise<Wind> {
  const { lat, lng } = CLUB.harbour;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    `&current=wind_speed_10m,wind_gusts_10m,wind_direction_10m` +
    `&hourly=wind_gusts_10m&forecast_days=2&wind_speed_unit=kn&timezone=GMT`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const json = (await res.json()) as OpenMeteoResponse;
  const c = json.current;
  if (!c || typeof c.wind_gusts_10m !== "number") throw new Error("No wind data");

  let next3hMaxGustKt: number | null = null;
  const now = Date.now();
  const hourStart = now - (now % 3_600_000);
  json.hourly?.time.forEach((t, i) => {
    const at = Date.parse(`${t}:00Z`);
    const g = json.hourly?.wind_gusts_10m[i];
    if (typeof g === "number" && at >= hourStart && at <= now + 3 * 3_600_000) {
      next3hMaxGustKt = Math.max(next3hMaxGustKt ?? 0, g);
    }
  });

  return {
    speedKt: c.wind_speed_10m,
    gustKt: c.wind_gusts_10m,
    directionDeg: c.wind_direction_10m,
    validAt: Date.parse(`${c.time}:00Z`),
    next3hMaxGustKt,
  };
}
