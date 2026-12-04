import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "./supabase";
import type { EndedBy, Ping, Session } from "./types";

/**
 * One interface, two back ends:
 *  - SupabaseStore: shared between every phone, live via Supabase Realtime.
 *  - LocalStore:    used when no Supabase keys are set. Data stays in this browser
 *                   (tabs on the same device still update each other), so the app
 *                   runs and can be tested straight out of the box.
 */

export type StoreMode = "supabase" | "local";
export type LiveStatus = "live" | "connecting" | "offline";

export interface EndRequest {
  id: string;
  status: "ashore" | "auto_ended";
  endedBy: EndedBy;
  endedAt: string;
}

export interface AshoreChecks {
  id: string;
  ashore_checks: string[];
  problems: string[];
  ashore_checks_at: string;
}

export class StoreError extends Error {
  /** true when retrying will not help (e.g. the database refused the write). */
  readonly permanent: boolean;
  constructor(message: string, permanent: boolean) {
    super(message);
    this.name = "StoreError";
    this.permanent = permanent;
  }
}

export interface Store {
  mode: StoreMode;
  upsertSession(session: Session): Promise<void>;
  endSession(req: EndRequest): Promise<void>;
  insertPings(pings: Ping[]): Promise<void>;
  saveAshoreChecks(checks: AshoreChecks): Promise<void>;
  getSession(id: string): Promise<Session | null>;
  listActiveSessions(): Promise<Session[]>;
  listEndedSince(sinceIso: string): Promise<Session[]>;
  listPings(sessionId: string): Promise<Ping[]>;
  /** Local mode only: used to tidy away demo boats. */
  deleteSessions?(ids: string[]): Promise<void>;
  subscribe(onChange: () => void, onStatus?: (s: LiveStatus) => void): () => void;
}

const ACTIVE: Session["status"][] = ["on_water", "auto_ended"];

/* ------------------------------------------------------------------ Supabase */

const REQUEST_TIMEOUT_MS = 15_000;

interface Result<T> {
  data: T;
  error: { message: string } | null;
  status: number;
}

/** Network failures come back with status 0; 4xx (except timeouts/rate limits) will not fix themselves. */
function unwrap<T>(res: Result<T>): T {
  if (res.error) {
    const s = res.status;
    const permanent = s >= 400 && s < 500 && s !== 408 && s !== 429;
    throw new StoreError(res.error.message || "Request failed", permanent);
  }
  return res.data;
}

function timeout(): AbortSignal {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const c = new AbortController();
  setTimeout(() => c.abort(), REQUEST_TIMEOUT_MS);
  return c.signal;
}

class SupabaseStore implements Store {
  readonly mode = "supabase" as const;
  private sb: SupabaseClient;

  constructor(sb: SupabaseClient) {
    this.sb = sb;
  }

  async upsertSession(session: Session) {
    unwrap(
      await this.sb
        .from("sessions")
        .upsert(session, { onConflict: "id", ignoreDuplicates: true })
        .abortSignal(timeout()),
    );
  }

  async endSession({ id, status, endedBy, endedAt }: EndRequest) {
    let q = this.sb
      .from("sessions")
      .update({ status, ended_by: endedBy, ended_at: endedAt })
      .eq("id", id);
    // Never overwrite an earlier sign-off; the 3-hour cutoff only applies to boats still on the water.
    q = status === "ashore" ? q.neq("status", "ashore") : q.eq("status", "on_water");
    unwrap(await q.abortSignal(timeout()));
  }

  async insertPings(pings: Ping[]) {
    if (!pings.length) return;
    unwrap(
      await this.sb
        .from("gps_pings")
        .upsert(pings, { onConflict: "id", ignoreDuplicates: true })
        .abortSignal(timeout()),
    );
  }

  async saveAshoreChecks({ id, ashore_checks, problems, ashore_checks_at }: AshoreChecks) {
    unwrap(
      await this.sb
        .from("sessions")
        .update({ ashore_checks, problems, ashore_checks_at })
        .eq("id", id)
        .abortSignal(timeout()),
    );
  }

  async getSession(id: string) {
    const data = unwrap(
      await this.sb.from("sessions").select("*").eq("id", id).abortSignal(timeout()).maybeSingle(),
    );
    return (data as Session | null) ?? null;
  }

  async listActiveSessions() {
    const data = unwrap(
      await this.sb
        .from("sessions")
        .select("*")
        .in("status", ACTIVE)
        .order("launched_at", { ascending: true })
        .abortSignal(timeout()),
    );
    return (data ?? []) as Session[];
  }

  async listEndedSince(sinceIso: string) {
    const data = unwrap(
      await this.sb
        .from("sessions")
        .select("*")
        .eq("status", "ashore")
        .gte("ended_at", sinceIso)
        .order("ended_at", { ascending: false })
        .limit(50)
        .abortSignal(timeout()),
    );
    return (data ?? []) as Session[];
  }

  async listPings(sessionId: string) {
    const data = unwrap(
      await this.sb
        .from("gps_pings")
        .select("id,session_id,lat,lng,speed_knots,heading,battery_pct,recorded_at")
        .eq("session_id", sessionId)
        .order("recorded_at", { ascending: true })
        .limit(2000)
        .abortSignal(timeout()),
    );
    return (data ?? []) as Ping[];
  }

  subscribe(onChange: () => void, onStatus?: (s: LiveStatus) => void) {
    onStatus?.("connecting");
    const channel = this.sb
      .channel(`byc-live-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "sessions" }, () => onChange())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "gps_pings" }, () => onChange())
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          onStatus?.("live");
          onChange();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          onStatus?.("offline");
        }
      });
    return () => {
      void this.sb.removeChannel(channel);
    };
  }
}

/* --------------------------------------------------------------------- Local */

const K_SESSIONS = "byc.db.sessions";
const K_PINGS = "byc.db.pings";
const LOCAL_EVENT = "byc-local-change";
const MAX_LOCAL_PINGS = 6000;

class LocalStore implements Store {
  readonly mode = "local" as const;

  private read<T>(key: string): T[] {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T[]) : [];
    } catch {
      return [];
    }
  }

  private write(key: string, rows: unknown[]) {
    localStorage.setItem(key, JSON.stringify(rows));
  }

  private changed() {
    window.dispatchEvent(new Event(LOCAL_EVENT));
  }

  /** Lets the offline queue be tested: switch the phone to aeroplane mode and writes fail like they would online. */
  private ensureOnline() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new StoreError("No network", false);
    }
  }

  async upsertSession(session: Session) {
    this.ensureOnline();
    const rows = this.read<Session>(K_SESSIONS);
    if (!rows.some((r) => r.id === session.id)) {
      rows.push(session);
      this.write(K_SESSIONS, rows);
      this.changed();
    }
  }

  async endSession({ id, status, endedBy, endedAt }: EndRequest) {
    this.ensureOnline();
    const rows = this.read<Session>(K_SESSIONS);
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    if (status === "ashore" && row.status === "ashore") return;
    if (status === "auto_ended" && row.status !== "on_water") return;
    Object.assign(row, { status, ended_by: endedBy, ended_at: endedAt });
    this.write(K_SESSIONS, rows);
    this.changed();
  }

  async insertPings(pings: Ping[]) {
    this.ensureOnline();
    if (!pings.length) return;
    const all = this.read<Ping>(K_PINGS);
    const seen = new Set(all.map((p) => p.id));
    const fresh = pings.filter((p) => !seen.has(p.id));
    if (!fresh.length) return;
    all.push(...fresh);
    this.write(K_PINGS, all.length > MAX_LOCAL_PINGS ? all.slice(all.length - MAX_LOCAL_PINGS) : all);
    // Same job as the database trigger: keep each session's latest position.
    const sessions = this.read<Session>(K_SESSIONS);
    for (const p of fresh) {
      const s = sessions.find((x) => x.id === p.session_id);
      if (s && (!s.last_ping_at || p.recorded_at >= s.last_ping_at)) {
        s.last_lat = p.lat;
        s.last_lng = p.lng;
        s.last_speed_knots = p.speed_knots;
        s.last_heading = p.heading;
        s.last_battery_pct = p.battery_pct ?? s.last_battery_pct;
        s.last_ping_at = p.recorded_at;
      }
    }
    this.write(K_SESSIONS, sessions);
    this.changed();
  }

  async saveAshoreChecks({ id, ashore_checks, problems, ashore_checks_at }: AshoreChecks) {
    this.ensureOnline();
    const rows = this.read<Session>(K_SESSIONS);
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    Object.assign(row, { ashore_checks, problems, ashore_checks_at });
    this.write(K_SESSIONS, rows);
    this.changed();
  }

  async getSession(id: string) {
    return this.read<Session>(K_SESSIONS).find((s) => s.id === id) ?? null;
  }

  async listActiveSessions() {
    return this.read<Session>(K_SESSIONS)
      .filter((s) => ACTIVE.includes(s.status))
      .sort((a, b) => a.launched_at.localeCompare(b.launched_at));
  }

  async listEndedSince(sinceIso: string) {
    return this.read<Session>(K_SESSIONS)
      .filter((s) => s.status === "ashore" && s.ended_at && s.ended_at >= sinceIso)
      .sort((a, b) => (b.ended_at ?? "").localeCompare(a.ended_at ?? ""))
      .slice(0, 50);
  }

  async listPings(sessionId: string) {
    return this.read<Ping>(K_PINGS)
      .filter((p) => p.session_id === sessionId)
      .sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
  }

  async deleteSessions(ids: string[]) {
    const drop = new Set(ids);
    this.write(K_SESSIONS, this.read<Session>(K_SESSIONS).filter((s) => !drop.has(s.id)));
    this.write(K_PINGS, this.read<Ping>(K_PINGS).filter((p) => !drop.has(p.session_id)));
    this.changed();
  }

  subscribe(onChange: () => void, onStatus?: (s: LiveStatus) => void) {
    const onLocal = () => onChange();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.startsWith("byc.db.")) onChange();
    };
    window.addEventListener(LOCAL_EVENT, onLocal);
    window.addEventListener("storage", onStorage);
    onStatus?.("live");
    return () => {
      window.removeEventListener(LOCAL_EVENT, onLocal);
      window.removeEventListener("storage", onStorage);
    };
  }
}

let instance: Store | null = null;

export function getStore(): Store {
  if (!instance) {
    const sb = getSupabase();
    instance = sb ? new SupabaseStore(sb) : new LocalStore();
  }
  return instance;
}
