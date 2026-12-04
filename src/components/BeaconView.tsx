"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BEACON } from "@/config/clubData";
import { saveActive, type ActiveBeacon } from "@/lib/activeSession";
import { bearingDeg, distanceM, METRES_PER_NM, MS_TO_KNOTS } from "@/lib/geo";
import { startRealGps, startSimulatedGps, type Fix } from "@/lib/gps";
import { enqueue, flushOutbox, pendingCount, pendingPingCount } from "@/lib/outbox";
import type { Store } from "@/lib/store";
import { fmtClock, fmtDuration, fmtElapsed } from "@/lib/time";
import { uuid } from "@/lib/uuid";
import AshoreChecklist from "./AshoreChecklist";

type WakeState = "pending" | "on" | "off" | "unsupported";
type SyncState = "connecting" | "connected" | "buffering" | "error";

interface LiveFix extends Fix {
  speedKt: number | null;
  headingDeg: number | null;
}

interface BatteryLike extends EventTarget {
  level: number;
}

/** A position older than this is not sent: shore then sees "no signal" rather than a stale dot. */
const FIX_MAX_AGE_MS = 120_000;
const SIM_PING_MS = 10_000;
const RETRY_MS = 15_000;

const round = (v: number, dp: number) => Math.round(v * 10 ** dp) / 10 ** dp;

export default function BeaconView({
  initial,
  store,
  sim,
  onFinished,
}: {
  initial: ActiveBeacon;
  store: Store;
  sim: boolean;
  onFinished: () => void;
}) {
  const [beacon, setBeacon] = useState(initial);
  const { session, phase } = beacon;
  const [now, setNow] = useState(() => Date.now());
  const [fix, setFix] = useState<LiveFix | null>(null);
  const [gpsError, setGpsError] = useState<{ code: number; message: string } | null>(null);
  const [wake, setWake] = useState<WakeState>(() => ("wakeLock" in navigator ? "pending" : "unsupported"));
  const [battery, setBattery] = useState<number | null>(null);
  const [sync, setSync] = useState<{ state: SyncState; pings: number; all: number; message?: string; lastOk?: number }>(
    () => ({ state: "connecting", pings: pendingPingCount(), all: pendingCount() }),
  );
  const [confirming, setConfirming] = useState(false);
  const [skipArmed, setSkipArmed] = useState(false);

  const beaconRef = useRef(initial);
  const fixRef = useRef<LiveFix | null>(null);
  const anchorRef = useRef<{ lat: number; lng: number } | null>(null);
  const historyRef = useRef<Fix[]>([]);
  const distanceRef = useRef(initial.distanceM);
  const batteryRef = useRef<number | null>(null);
  const wakeRequestRef = useRef<() => void>(() => {});

  const launchedAt = Date.parse(session.launched_at);
  const dueAt = Date.parse(session.expected_return_at);
  const cutoffAt = launchedAt + BEACON.hardCutoffMinutes * 60_000;

  /** Saves to this phone (so a reload resumes) and re-renders. */
  const update = useCallback((patch: Partial<ActiveBeacon>) => {
    const next = { ...beaconRef.current, ...patch, distanceM: distanceRef.current };
    beaconRef.current = next;
    saveActive(next);
    setBeacon(next);
  }, []);

  /** Sends the queue to shore, then checks whether shore cover has already signed this boat off. */
  const runSync = useCallback(async () => {
    const r = await flushOutbox(store);
    const t = Date.now();
    setSync((prev) => ({
      state: r.ok ? "connected" : r.permanent ? "error" : "buffering",
      pings: pendingPingCount(),
      all: pendingCount(),
      message: r.error,
      lastOk: r.ok ? t : prev.lastOk,
    }));
    if (!r.ok || beaconRef.current.phase === "done") return;
    try {
      const remote = await store.getSession(beaconRef.current.session.id);
      if (remote?.status === "ashore") {
        update({ phase: "done", doneReason: "shore", endedAt: remote.ended_at ?? new Date().toISOString() });
      }
    } catch {
      /* next heartbeat will try again */
    }
  }, [store, update]);

  const queuePing = useCallback(() => {
    const f = fixRef.current;
    if (!f || Date.now() - f.time > FIX_MAX_AGE_MS) return;
    enqueue({
      kind: "ping",
      ping: {
        id: uuid(),
        session_id: beaconRef.current.session.id,
        lat: round(f.lat, 6),
        lng: round(f.lng, 6),
        speed_knots: f.speedKt == null ? null : round(f.speedKt, 1),
        heading: f.headingDeg == null ? null : Math.round(f.headingDeg),
        battery_pct: batteryRef.current,
        recorded_at: new Date().toISOString(),
      },
    });
  }, []);

  const stopByCutoff = useCallback(() => {
    enqueue({
      kind: "end",
      end: { id: beaconRef.current.session.id, status: "auto_ended", endedBy: "auto", endedAt: new Date().toISOString() },
    });
    update({ phase: "cutoff" });
    void runSync();
  }, [update, runSync]);

  const backAshore = useCallback(() => {
    if (beaconRef.current.phase === "tracking") queuePing();
    const endedAt = new Date().toISOString();
    enqueue({ kind: "end", end: { id: beaconRef.current.session.id, status: "ashore", endedBy: "rower", endedAt } });
    setConfirming(false);
    update({ phase: "done", doneReason: "rower", endedAt });
    void runSync();
  }, [queuePing, update, runSync]);

  const saveAshoreChecks = useCallback(
    (checks: string[], problems: string[]) => {
      enqueue({
        kind: "checks",
        checks: {
          id: beaconRef.current.session.id,
          ashore_checks: checks,
          problems,
          ashore_checks_at: new Date().toISOString(),
        },
      });
      update({ ashoreChecksSaved: true });
      window.scrollTo(0, 0);
      void runSync();
    },
    [update, runSync],
  );

  const stopRef = useRef(stopByCutoff);
  useEffect(() => {
    stopRef.current = stopByCutoff;
  }, [stopByCutoff]);

  // Clock, plus the hard 3-hour cutoff (checked every second so it survives a reload or a sleeping timer).
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const b = beaconRef.current;
      const cut = Date.parse(b.session.launched_at) + BEACON.hardCutoffMinutes * 60_000;
      if (b.phase === "tracking" && t >= cut) stopRef.current();
    }, 1_000);
    return () => clearInterval(id);
  }, []);

  // GPS + 60-second heartbeat. Runs only while tracking; leaving this phase stops watchPosition.
  useEffect(() => {
    if (phase !== "tracking") return;
    let first = true;
    const onFix = (raw: Fix) => {
      // Speed and heading: use the phone's own values; if it gives none, work them out over the
      // last 8-30 seconds rather than between two fixes, so GPS jitter doesn't read as speed.
      const hist = historyRef.current;
      hist.push(raw);
      while (hist.length > 1 && raw.time - hist[0].time > 30_000) hist.shift();
      let speedKt = raw.speedMs != null && raw.speedMs >= 0 ? raw.speedMs * MS_TO_KNOTS : null;
      let headingDeg = raw.heading != null && !Number.isNaN(raw.heading) ? raw.heading : null;
      const ref = hist[0];
      const dt = (raw.time - ref.time) / 1000;
      if (dt >= 8) {
        const d = distanceM(ref.lat, ref.lng, raw.lat, raw.lng);
        if (speedKt == null) speedKt = d < raw.accuracy ? 0 : (d / dt) * MS_TO_KNOTS;
        if (headingDeg == null && d >= Math.max(10, raw.accuracy)) headingDeg = bearingDeg(ref.lat, ref.lng, raw.lat, raw.lng);
      }
      // Distance rowed: only count moves bigger than the GPS error, so a boat sitting still doesn't add miles.
      if (raw.accuracy <= 50) {
        const a = anchorRef.current;
        if (!a) anchorRef.current = { lat: raw.lat, lng: raw.lng };
        else {
          const moved = distanceM(a.lat, a.lng, raw.lat, raw.lng);
          if (moved >= Math.max(15, raw.accuracy)) {
            distanceRef.current += moved;
            anchorRef.current = { lat: raw.lat, lng: raw.lng };
          }
        }
      }
      const next: LiveFix = { ...raw, speedKt, headingDeg };
      fixRef.current = next;
      setFix(next);
      setGpsError(null);
      if (first) {
        first = false;
        queuePing();
        void runSync();
      }
    };
    const gps = sim
      ? startSimulatedGps(onFix)
      : startRealGps(onFix, (code, message) => setGpsError({ code, message }));
    const beat = setInterval(
      () => {
        queuePing();
        update({});
        void runSync();
      },
      sim ? SIM_PING_MS : BEACON.pingIntervalSeconds * 1000,
    );
    return () => {
      gps.stop();
      clearInterval(beat);
    };
  }, [phase, sim, queuePing, runSync, update]);

  // Retry the queue while anything is waiting, and the moment the phone says it is back online.
  useEffect(() => {
    const first = setTimeout(() => void runSync(), 0);
    const id = setInterval(() => {
      if (pendingCount() > 0) void runSync();
    }, RETRY_MS);
    const onOnline = () => void runSync();
    window.addEventListener("online", onOnline);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      window.removeEventListener("online", onOnline);
    };
  }, [runSync]);

  // Screen Wake Lock: keeps the screen (and so GPS) on, re-requested whenever the page comes back into view.
  useEffect(() => {
    if (phase !== "tracking" || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      if (sentinel && !sentinel.released) return;
      try {
        const s = await navigator.wakeLock.request("screen");
        if (cancelled) {
          void s.release();
          return;
        }
        sentinel = s;
        setWake("on");
        s.addEventListener("release", () => {
          if (!cancelled) setWake("off");
        });
      } catch {
        if (!cancelled) setWake("off");
      }
    };
    wakeRequestRef.current = () => void request();
    void request();
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      wakeRequestRef.current = () => {};
      document.removeEventListener("visibilitychange", onVisible);
      if (sentinel && !sentinel.released) void sentinel.release();
    };
  }, [phase]);

  // Battery level (Chrome on Android; iPhones don't share it).
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
    if (!nav.getBattery) return;
    let bat: BatteryLike | null = null;
    const read = () => {
      if (!bat) return;
      batteryRef.current = Math.round(bat.level * 100);
      setBattery(batteryRef.current);
    };
    nav
      .getBattery()
      .then((b) => {
        bat = b;
        read();
        b.addEventListener("levelchange", read);
      })
      .catch(() => {});
    return () => bat?.removeEventListener("levelchange", read);
  }, []);

  useEffect(() => {
    if (!skipArmed) return;
    const t = setTimeout(() => setSkipArmed(false), 5_000);
    return () => clearTimeout(t);
  }, [skipArmed]);

  // Cancel the "are you ashore?" question if nobody answers it.
  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 15_000);
    return () => clearTimeout(t);
  }, [confirming]);

  /* ----------------------------------------------------------------- views */

  const syncLine = (() => {
    const local = store.mode === "local" ? " (this phone only)" : "";
    switch (sync.state) {
      case "connected":
        return { cls: "text-sea-green", text: `Connected${local}`, sub: sync.lastOk ? `Last sent ${fmtClock(sync.lastOk)}` : "" };
      case "buffering":
        return {
          cls: "text-sea-amber",
          text: `Offline — Buffering ${sync.pings} Ping${sync.pings === 1 ? "" : "s"}`,
          sub: "Will send automatically when signal returns",
        };
      case "error":
        return { cls: "text-sea-red", text: "Shore NOT receiving", sub: sync.message ?? "" };
      default:
        return { cls: "text-neutral-400", text: "Connecting to shore…", sub: "" };
    }
  })();

  const distanceNm = (beacon.distanceM / METRES_PER_NM).toFixed(1);

  if (phase === "done") {
    const stillSending = sync.all > 0;
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-5 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <p className="text-5xl font-black text-sea-green">Back ashore</p>
        <p className="text-2xl font-bold">{session.boat_name}</p>
        <p className="text-xl text-neutral-300">
          {beacon.doneReason === "shore" ? "Shore cover signed you off" : "Logged ashore"}
          {beacon.endedAt ? ` at ${fmtClock(beacon.endedAt)}` : ""}.
        </p>
        <dl className="tnum grid grid-cols-2 gap-4 text-xl">
          <div>
            <dt className="text-sm text-neutral-400">Time out</dt>
            <dd className="font-bold">{fmtDuration(Date.parse(beacon.endedAt ?? session.launched_at) - launchedAt)}</dd>
          </div>
          <div>
            <dt className="text-sm text-neutral-400">Distance (approx.)</dt>
            <dd className="font-bold">{distanceNm} nm</dd>
          </div>
        </dl>
        <p className={`rounded-2xl border-2 p-4 text-xl font-bold ${stillSending ? "border-sea-amber text-sea-amber" : "border-sea-green text-sea-green"}`}>
          {stillSending
            ? "Still sending to shore. Keep this page open until this turns green."
            : beacon.ashoreChecksSaved
              ? "Shore has your sign-off and checks. Tracking is off."
              : "Shore has your sign-off. Tracking is off."}
        </p>

        {beacon.ashoreChecksSaved ? (
          <>
            <p className="text-xl font-bold text-sea-green">End-of-session checks saved.</p>
            <button
              type="button"
              onClick={onFinished}
              className="mt-auto min-h-[88px] w-full rounded-2xl border-2 border-white text-3xl font-black"
            >
              FINISH
            </button>
          </>
        ) : (
          <>
            <AshoreChecklist onSave={saveAshoreChecks} />
            <button
              type="button"
              onClick={() => (skipArmed ? onFinished() : setSkipArmed(true))}
              className="min-h-[64px] w-full rounded-2xl border-2 border-neutral-600 text-lg font-bold text-neutral-300"
            >
              {skipArmed ? "Tap again to finish without checks" : "Finish without checks"}
            </button>
          </>
        )}
      </main>
    );
  }

  const overdue = now > dueAt;
  const fixFresh = fix && now - fix.time < 30_000;
  const speed = fixFresh && fix.speedKt != null ? fix.speedKt.toFixed(1) : "—";

  return (
    <main
      className="relative mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-5 pb-6 pt-[max(1rem,env(safe-area-inset-top))]"
      onPointerDown={() => {
        if (phase === "tracking" && wake === "off") wakeRequestRef.current();
      }}
    >
      {phase === "tracking" &&
        (wake === "on" || wake === "pending" ? (
          <p className="rounded-xl border border-sea-amber/60 px-3 py-2 text-base font-semibold text-sea-amber">
            Leave screen unlocked inside pouch — turn brightness down to save battery.
          </p>
        ) : (
          <p className="rounded-xl border-2 border-sea-red px-3 py-2 text-base font-bold text-sea-red">
            {wake === "unsupported"
              ? "This browser can't keep the screen awake. Set Auto-Lock to Never, or tracking stops when the screen locks."
              : "Screen may lock and stop tracking — tap anywhere to keep it awake."}
          </p>
        ))}

      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black leading-tight">{session.boat_name}</h1>
          <p className="text-lg text-neutral-400">
            {session.cox_name} · {session.crew_count} aboard
          </p>
        </div>
        {sim && <span className="rounded border border-sea-amber px-2 py-1 text-xs font-bold text-sea-amber">SIM GPS ×5</span>}
      </header>

      {phase === "cutoff" ? (
        <section className="flex flex-1 flex-col justify-center gap-4">
          <p className="text-4xl font-black text-sea-amber">Tracking stopped</p>
          <p className="text-xl text-neutral-200">
            GPS switched off automatically after {BEACON.hardCutoffMinutes / 60} hours. Shore cover still shows this boat
            as <strong className="text-sea-red">not confirmed ashore</strong>.
          </p>
          <p className="text-xl text-neutral-200">Tap BACK ASHORE as soon as everyone has landed.</p>
        </section>
      ) : (
        <section className="flex flex-1 flex-col justify-center gap-5">
          <div>
            <p className="text-sm font-semibold text-neutral-500">ELAPSED</p>
            <p className="tnum text-6xl font-black">{fmtElapsed(now - launchedAt)}</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-neutral-500">BOAT SPEED</p>
            <p className="tnum text-8xl font-black leading-none">
              {speed}
              <span className="ml-2 text-3xl font-bold text-neutral-400">kt</span>
            </p>
          </div>
          <p className="tnum text-lg text-neutral-300">
            {gpsError?.code === 1
              ? null
              : fix
                ? `GPS ±${Math.round(fix.accuracy)} m${fix.headingDeg != null ? ` · Heading ${Math.round(fix.headingDeg)}°` : ""}`
                : "Finding GPS position…"}
            {battery != null ? ` · Battery ${battery}%` : ""}
          </p>
          {gpsError?.code === 1 && (
            <div className="rounded-2xl border-2 border-sea-red p-4 text-lg text-white">
              <p className="font-black text-sea-red">Location is blocked — shore cannot see you.</p>
              <p className="mt-1">
                iPhone: Settings › Privacy &amp; Security › Location Services › Safari Websites › While Using. Android: tap
                the icon left of the web address › Permissions › Location. Then reload this page.
              </p>
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-line bg-panel p-4">
        <p className="text-sm font-semibold text-neutral-500">SHORE SYNC</p>
        <p className={`text-2xl font-black ${syncLine.cls}`}>{syncLine.text}</p>
        {syncLine.sub && <p className="text-base text-neutral-400">{syncLine.sub}</p>}
        <p className={`tnum mt-2 text-base ${overdue ? "font-bold text-sea-red" : "text-neutral-400"}`}>
          {overdue ? `Past planned return (${fmtClock(dueAt)}) — shore will be looking for you` : `Due back ${fmtClock(dueAt)}`}
          {phase === "tracking" ? ` · Tracking ends ${fmtClock(cutoffAt)}` : ""}
        </p>
      </section>

      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="min-h-[120px] w-full rounded-2xl bg-sea-red text-4xl font-black text-white"
      >
        BACK ASHORE
      </button>

      {confirming && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex flex-col gap-5 bg-black px-5 pb-8 pt-[max(2rem,env(safe-area-inset-top))]">
          <p className="text-4xl font-black">Is everyone ashore?</p>
          <p className="text-xl text-neutral-300">This stops tracking and tells shore cover {session.boat_name} is safely back.</p>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="min-h-[88px] w-full rounded-2xl border-2 border-white text-2xl font-black"
          >
            NO — STILL ON THE WATER
          </button>
          <button
            type="button"
            onClick={backAshore}
            className="mt-auto min-h-[120px] w-full rounded-2xl bg-sea-green text-3xl font-black text-black"
          >
            YES — ALL CREW ASHORE
          </button>
        </div>
      )}
    </main>
  );
}
