const EARTH_RADIUS_M = 6_371_000;
export const MS_TO_KNOTS = 1.9438444924;
export const METRES_PER_NM = 1852;

const toRad = (d: number) => (d * Math.PI) / 180;

export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

export function bearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export function compass16(deg: number): string {
  const d = ((deg % 360) + 360) % 360;
  return POINTS[Math.round(d / 22.5) % 16];
}

/** Degrees and decimal minutes, the format the Coastguard expects: 51°23.12′N 003°16.45′W */
export function formatDDM(lat: number, lng: number): string {
  const part = (v: number, pos: string, neg: string, degDigits: number) => {
    const hemi = v >= 0 ? pos : neg;
    const abs = Math.abs(v);
    let deg = Math.floor(abs);
    let min = (abs - deg) * 60;
    if (min >= 59.995) {
      deg += 1;
      min = 0;
    }
    return `${String(deg).padStart(degDigits, "0")}°${min.toFixed(2).padStart(5, "0")}′${hemi}`;
  };
  return `${part(lat, "N", "S", 2)} ${part(lng, "E", "W", 3)}`;
}

/** Position a given distance along a route that runs out and back (ping-pong). */
export function pointAlongRoute(route: [number, number][], metres: number): [number, number] {
  const legs: number[] = [];
  let total = 0;
  for (let i = 1; i < route.length; i++) {
    const d = distanceM(route[i - 1][0], route[i - 1][1], route[i][0], route[i][1]);
    legs.push(d);
    total += d;
  }
  if (total === 0) return route[0];
  let d = metres % (2 * total);
  if (d > total) d = 2 * total - d;
  for (let i = 0; i < legs.length; i++) {
    if (d <= legs[i]) {
      const f = legs[i] === 0 ? 0 : d / legs[i];
      const [aLat, aLng] = route[i];
      const [bLat, bLng] = route[i + 1];
      return [aLat + (bLat - aLat) * f, aLng + (bLng - aLng) * f];
    }
    d -= legs[i];
  }
  return route[route.length - 1];
}
