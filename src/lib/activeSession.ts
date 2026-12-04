import type { Session } from "./types";

/**
 * The outing in progress on this phone. Saved so that if Safari or Chrome reloads
 * the tab (common when a phone is short of memory), the beacon picks up where it left off.
 */
export type BeaconPhase = "tracking" | "cutoff" | "done";

export interface ActiveBeacon {
  session: Session;
  phase: BeaconPhase;
  doneReason?: "rower" | "shore";
  endedAt?: string;
  distanceM: number;
  /** End-of-session checklist has been saved (queued for shore). */
  ashoreChecksSaved?: boolean;
}

const KEY = "byc.active";

export function loadActive(): ActiveBeacon | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as ActiveBeacon) : null;
  } catch {
    return null;
  }
}

export function saveActive(a: ActiveBeacon) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* storage full or blocked: the beacon still runs, it just can't resume after a reload */
  }
}

export function clearActive() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
