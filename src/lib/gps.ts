import { MS_TO_KNOTS, bearingDeg, pointAlongRoute } from "./geo";
import { ROUTES } from "./demo";

export interface Fix {
  lat: number;
  lng: number;
  accuracy: number;
  speedMs: number | null;
  heading: number | null;
  /** Time the fix arrived (ms). */
  time: number;
}

export interface GpsHandle {
  stop(): void;
}

export function startRealGps(
  onFix: (f: Fix) => void,
  onError: (code: number, message: string) => void,
): GpsHandle {
  if (!("geolocation" in navigator)) {
    onError(2, "This browser cannot share its location.");
    return { stop() {} };
  }
  const id = navigator.geolocation.watchPosition(
    (p) =>
      onFix({
        lat: p.coords.latitude,
        lng: p.coords.longitude,
        accuracy: p.coords.accuracy,
        speedMs: p.coords.speed ?? null,
        heading: p.coords.heading ?? null,
        time: Date.now(),
      }),
    (e) => onError(e.code, e.message),
    { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
  );
  return { stop: () => navigator.geolocation.clearWatch(id) };
}

/** Fake GPS for demos on a laptop (add ?sim to the address). Runs out from the harbour at 5x speed. */
export const SIM_KNOTS = 4.5;
export function startSimulatedGps(onFix: (f: Fix) => void): GpsHandle {
  const t0 = Date.now();
  const speedMs = SIM_KNOTS / MS_TO_KNOTS;
  let prev: [number, number] | null = null;
  const tick = () => {
    const metres = ((Date.now() - t0) / 1000) * speedMs * 5;
    const [lat, lng] = pointAlongRoute(ROUTES.east, metres);
    const heading = prev ? bearingDeg(prev[0], prev[1], lat, lng) : null;
    prev = [lat, lng];
    onFix({ lat, lng, accuracy: 5, speedMs, heading, time: Date.now() });
  };
  tick();
  const id = setInterval(tick, 2_000);
  return { stop: () => clearInterval(id) };
}
