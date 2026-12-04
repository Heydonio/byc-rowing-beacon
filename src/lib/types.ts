export type SessionStatus = "on_water" | "ashore" | "auto_ended";
export type EndedBy = "rower" | "shore" | "auto";

/** One outing. Mirrors the `sessions` table in supabase/schema.sql. */
export interface Session {
  id: string;
  boat_name: string;
  cox_name: string;
  crew_count: number;
  planned_minutes: number;
  launched_at: string;
  expected_return_at: string;
  status: SessionStatus;
  ended_at: string | null;
  ended_by: EndedBy | null;
  /** Latest position, kept up to date by a database trigger on gps_pings. */
  last_lat: number | null;
  last_lng: number | null;
  last_speed_knots: number | null;
  last_heading: number | null;
  last_battery_pct: number | null;
  last_ping_at: string | null;
  /** Pre-launch items ticked before tracking started. */
  launch_checks: string[] | null;
  /** End-of-session items ticked after landing, and any problems reported. */
  ashore_checks: string[] | null;
  problems: string[] | null;
  ashore_checks_at: string | null;
}

/** One GPS heartbeat. Mirrors the `gps_pings` table. */
export interface Ping {
  id: string;
  session_id: string;
  lat: number;
  lng: number;
  speed_knots: number | null;
  heading: number | null;
  battery_pct: number | null;
  recorded_at: string;
}
