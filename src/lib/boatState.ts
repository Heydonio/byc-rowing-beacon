import { BEACON } from "@/config/clubData";
import { fmtDuration } from "./time";
import type { Session } from "./types";

export type BoatTone = "ok" | "warn" | "alert";

export interface BoatView {
  session: Session;
  tone: BoatTone;
  label: string;
  overdue: boolean;
  stale: boolean;
  rank: number;
}

/** Works out how worried shore cover should be about one boat. */
export function viewBoat(s: Session, now: number): BoatView {
  const due = Date.parse(s.expected_return_at);
  const overdue = now > due;
  const lastPing = s.last_ping_at ? Date.parse(s.last_ping_at) : null;
  const silentFor = lastPing ? now - lastPing : now - Date.parse(s.launched_at);
  const stale = silentFor > BEACON.stalePingMinutes * 60_000;

  if (s.status === "auto_ended") {
    return { session: s, tone: "alert", label: "TRACKING STOPPED — NOT CONFIRMED ASHORE", overdue, stale, rank: 0 };
  }
  if (overdue) {
    return { session: s, tone: "alert", label: `OVERDUE ${fmtDuration(now - due)}`, overdue, stale, rank: 0 };
  }
  if (stale) {
    const label = lastPing ? `NO SIGNAL ${fmtDuration(silentFor)}` : "NO GPS FIX YET";
    return { session: s, tone: "warn", label, overdue, stale, rank: 1 };
  }
  return { session: s, tone: "ok", label: "ON WATER", overdue, stale, rank: 2 };
}

export function sortBoats(views: BoatView[]): BoatView[] {
  return [...views].sort(
    (a, b) => a.rank - b.rank || a.session.expected_return_at.localeCompare(b.session.expected_return_at),
  );
}
