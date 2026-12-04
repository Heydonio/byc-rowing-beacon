import { ASHORE_CHECKS, COXES, launchChecksFor } from "@/config/clubData";
import { bearingDeg, METRES_PER_NM, pointAlongRoute } from "./geo";
import type { Store } from "./store";
import type { Ping, Session } from "./types";
import { uuid } from "./uuid";

/**
 * Simulated boats for showing the shore dashboard without going afloat.
 * Routes are rough offshore lines around Barry Island, for illustration only.
 */
export const ROUTES: Record<"east" | "west" | "bay", [number, number][]> = {
  east: [
    [51.3896, -3.2862],
    [51.3852, -3.2851],
    [51.3828, -3.2770],
    [51.3826, -3.2680],
    [51.3836, -3.2590],
    [51.3856, -3.2490],
    [51.3872, -3.2380],
    [51.3884, -3.2270],
  ],
  west: [
    [51.3896, -3.2862],
    [51.3858, -3.2895],
    [51.3842, -3.2980],
    [51.3846, -3.3080],
    [51.3858, -3.3180],
  ],
  bay: [
    [51.3872, -3.2745],
    [51.3858, -3.2700],
    [51.3866, -3.2660],
    [51.3876, -3.2700],
  ],
};

interface DemoBoat {
  id: string;
  route: keyof typeof ROUTES;
  knots: number;
  launchedAt: number;
  live: boolean;
  battery: number;
}

interface DemoState {
  seededAt: number;
  boats: DemoBoat[];
}

const KEY = "byc.demo";
/** Live demo boats move faster than real life so the movement is visible. */
const SPEED_UP = 8;

function load(): DemoState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DemoState) : null;
  } catch {
    return null;
  }
}

export const hasDemo = () => load() !== null;

function positionAt(b: DemoBoat, t: number, seededAt: number): [number, number] {
  const realSecs = (Math.min(t, seededAt) - b.launchedAt) / 1000;
  const fastSecs = Math.max(0, t - seededAt) / 1000;
  const metres = ((realSecs + fastSecs * SPEED_UP) * b.knots * METRES_PER_NM) / 3600;
  return pointAlongRoute(ROUTES[b.route], metres);
}

function pingAt(b: DemoBoat, t: number, seededAt: number): Ping {
  const [lat, lng] = positionAt(b, t, seededAt);
  const [pLat, pLng] = positionAt(b, t - 20_000, seededAt);
  return {
    id: uuid(),
    session_id: b.id,
    lat,
    lng,
    speed_knots: b.knots,
    heading: Math.round(bearingDeg(pLat, pLng, lat, lng)),
    battery_pct: b.battery,
    recorded_at: new Date(t).toISOString(),
  };
}

export async function seedDemo(store: Store) {
  const now = Date.now();
  const defs = [
    { boat: "Celtic Longboat 1 (demo)", cox: COXES[0], crew: 5, planned: 120, agoMin: 70, route: "east" as const, knots: 4.2, live: true, silentMin: 0, battery: 81 },
    { boat: "Yawl (demo)", cox: COXES[1], crew: 3, planned: 90, agoMin: 104, route: "west" as const, knots: 3.1, live: true, silentMin: 0, battery: 64 },
    { boat: "Coastal Scull 1 (demo)", cox: "Other / Guest", crew: 1, planned: 60, agoMin: 38, route: "bay" as const, knots: 2.4, live: false, silentMin: 8, battery: 19 },
  ];
  const state: DemoState = { seededAt: now, boats: [] };

  for (const d of defs) {
    const launchedAt = now - d.agoMin * 60_000;
    const boat: DemoBoat = { id: uuid(), route: d.route, knots: d.knots, launchedAt, live: d.live, battery: d.battery };
    const session: Session = {
      id: boat.id,
      boat_name: d.boat,
      cox_name: d.cox,
      crew_count: d.crew,
      planned_minutes: d.planned,
      launched_at: new Date(launchedAt).toISOString(),
      expected_return_at: new Date(launchedAt + d.planned * 60_000).toISOString(),
      status: "on_water",
      ended_at: null,
      ended_by: null,
      last_lat: null,
      last_lng: null,
      last_speed_knots: null,
      last_heading: null,
      last_battery_pct: null,
      last_ping_at: null,
      launch_checks: launchChecksFor(d.boat.replace(" (demo)", "")),
      ashore_checks: null,
      problems: null,
      ashore_checks_at: null,
    };
    await store.upsertSession(session);
    const pings: Ping[] = [];
    for (let t = launchedAt + 60_000; t <= now - d.silentMin * 60_000; t += 60_000) {
      pings.push(pingAt(boat, t, now));
    }
    await store.insertPings(pings);
    state.boats.push(boat);
  }

  // One boat already back, with its end checks and a reported problem, to show that part of the dashboard.
  const back: DemoBoat = { id: uuid(), route: "east", knots: 4, launchedAt: now - 150 * 60_000, live: false, battery: 70 };
  await store.upsertSession({
    id: back.id,
    boat_name: "Celtic Longboat 2 (demo)",
    cox_name: COXES[2],
    crew_count: 5,
    planned_minutes: 120,
    launched_at: new Date(back.launchedAt).toISOString(),
    expected_return_at: new Date(back.launchedAt + 120 * 60_000).toISOString(),
    status: "on_water",
    ended_at: null,
    ended_by: null,
    last_lat: null,
    last_lng: null,
    last_speed_knots: null,
    last_heading: null,
    last_battery_pct: null,
    last_ping_at: null,
    launch_checks: launchChecksFor("Celtic Longboat 2"),
    ashore_checks: null,
    problems: null,
    ashore_checks_at: null,
  });
  const landed = new Date(now - 35 * 60_000).toISOString();
  await store.endSession({ id: back.id, status: "ashore", endedBy: "rower", endedAt: landed });
  await store.saveAshoreChecks({
    id: back.id,
    ashore_checks: ASHORE_CHECKS,
    problems: ["Oar or rowlock damaged"],
    ashore_checks_at: new Date(now - 30 * 60_000).toISOString(),
  });
  state.boats.push(back);

  localStorage.setItem(KEY, JSON.stringify(state));
}

/** Moves the live demo boats on. Called every few seconds while the shore page is open. */
export async function demoTick(store: Store) {
  const state = load();
  if (!state) return;
  const now = Date.now();
  const pings: Ping[] = [];
  for (const b of state.boats) {
    if (!b.live) continue;
    const s = await store.getSession(b.id);
    if (s?.status === "on_water") pings.push(pingAt(b, now, state.seededAt));
  }
  if (pings.length) await store.insertPings(pings);
}

export async function clearDemo(store: Store) {
  const state = load();
  localStorage.removeItem(KEY);
  if (!state) return;
  const ids = state.boats.map((b) => b.id);
  if (store.deleteSessions) {
    await store.deleteSessions(ids);
  } else {
    const endedAt = new Date().toISOString();
    for (const id of ids) await store.endSession({ id, status: "ashore", endedBy: "shore", endedAt });
  }
}
