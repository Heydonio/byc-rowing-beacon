"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CLUB } from "@/config/clubData";
import { sortBoats, viewBoat } from "@/lib/boatState";
import { clearDemo, demoTick, hasDemo, seedDemo } from "@/lib/demo";
import { getStore, type LiveStatus } from "@/lib/store";
import { fmtClock, startOfTodayIso } from "@/lib/time";
import type { Ping, Session } from "@/lib/types";
import BoatCard from "./BoatCard";
import EmergencyStrip from "./EmergencyStrip";
import ShoreMap from "./ShoreMap";

const POLL_MS = 30_000;
const TICK_MS = 15_000;
const DEMO_TICK_MS = 4_000;

const ENDED_BY: Record<string, string> = { rower: "by crew", shore: "by shore", auto: "auto" };

export default function ShoreApp() {
  const [store] = useState(getStore);
  const [showDemo] = useState(() => store.mode === "local" || new URLSearchParams(window.location.search).has("demo"));
  const [sessions, setSessions] = useState<Session[]>([]);
  const [ended, setEnded] = useState<Session[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [live, setLive] = useState<LiveStatus>(store.mode === "local" ? "live" : "connecting");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [trail, setTrail] = useState<Ping[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [night, setNight] = useState(true);
  const [fitRequest, setFitRequest] = useState(0);
  const [demoOn, setDemoOn] = useState(hasDemo);
  const [demoBusy, setDemoBusy] = useState(false);
  const selectedRef = useRef<string | null>(null);

  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);

  const refresh = useCallback(async () => {
    try {
      const [active, done] = await Promise.all([store.listActiveSessions(), store.listEndedSince(startOfTodayIso())]);
      setSessions(active);
      setEnded(done);
      setLoadError(null);
      setNow(Date.now());
      const sel = selectedRef.current;
      if (sel) {
        const pings = await store.listPings(sel);
        if (selectedRef.current === sel) setTrail(pings);
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load boats");
    } finally {
      setLoaded(true);
    }
  }, [store]);

  // Live updates (Supabase Realtime, or other tabs in local mode), with a 30-second poll as a safety net.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const soon = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 250);
    };
    const unsubscribe = store.subscribe(soon, setLive);
    soon();
    const poll = setInterval(() => void refresh(), POLL_MS);
    return () => {
      unsubscribe();
      clearInterval(poll);
      if (timer) clearTimeout(timer);
    };
  }, [store, refresh]);

  // Keeps "Last ping X mins ago" and OVERDUE current between updates.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let alive = true;
    store
      .listPings(selectedId)
      .then((p) => {
        if (alive) setTrail(p);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [selectedId, store]);

  useEffect(() => {
    if (!demoOn) return;
    const id = setInterval(() => void demoTick(store).catch(() => {}), DEMO_TICK_MS);
    return () => clearInterval(id);
  }, [demoOn, store]);

  const boats = useMemo(() => sortBoats(sessions.map((s) => viewBoat(s, now))), [sessions, now]);
  const alerts = boats.filter((b) => b.tone === "alert").length;
  const reported = ended.filter((s) => s.problems?.length);

  useEffect(() => {
    document.title = alerts ? `(${alerts}) ALERT · Shore cover` : "Shore cover";
  }, [alerts]);

  const select = (id: string) => {
    setTrail([]);
    setSelectedId((cur) => (cur === id ? null : id));
  };

  const markAshore = async (id: string) => {
    await store.endSession({ id, status: "ashore", endedBy: "shore", endedAt: new Date().toISOString() });
    if (selectedRef.current === id) {
      setSelectedId(null);
      setTrail([]);
    }
    await refresh();
  };

  const toggleDemo = async () => {
    setDemoBusy(true);
    try {
      if (demoOn) {
        await clearDemo(store);
        setDemoOn(false);
        setSelectedId(null);
        setTrail([]);
      } else {
        await seedDemo(store);
        setDemoOn(true);
        setFitRequest((n) => n + 1);
      }
      await refresh();
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Demo failed");
    } finally {
      setDemoBusy(false);
    }
  };

  const liveText =
    store.mode === "local"
      ? { cls: "text-sea-amber", text: "Demo mode" }
      : live === "live"
        ? { cls: "text-sea-green", text: "Live" }
        : live === "connecting"
          ? { cls: "text-neutral-400", text: "Connecting…" }
          : { cls: "text-sea-red", text: "Reconnecting…" };

  return (
    <div className="fixed inset-0 flex flex-col bg-black text-white">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="mr-auto">
          <h1 className="text-lg font-black leading-tight">Shore cover · {CLUB.name}</h1>
          <p className="tnum text-sm text-neutral-400">
            <span className={`font-bold ${liveText.cls}`}>● {liveText.text}</span> · {fmtClock(now)} ·{" "}
            {boats.length} on the water
            {alerts > 0 && <span className="font-bold text-sea-red"> · {alerts} need attention</span>}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFitRequest((n) => n + 1)}
          className="min-h-[44px] rounded-lg border border-neutral-600 px-3 text-sm font-bold"
        >
          Show all boats
        </button>
        <button
          type="button"
          onClick={() => setNight((n) => !n)}
          className="min-h-[44px] rounded-lg border border-neutral-600 px-3 text-sm font-bold"
        >
          {night ? "Day map" : "Night map"}
        </button>
        <Link href="/" className="min-h-[44px] content-center rounded-lg border border-neutral-600 px-3 text-sm font-bold">
          Launch screen
        </Link>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative min-h-[42vh] flex-1">
          <ShoreMap
            boats={boats}
            selectedId={selectedId}
            trail={trail}
            night={night}
            fitRequest={fitRequest}
            onSelect={select}
          />
        </div>

        <aside className="max-h-[48vh] shrink-0 space-y-3 overflow-y-auto border-t border-line p-3 lg:max-h-none lg:w-[420px] lg:border-l lg:border-t-0">
          {store.mode === "local" && (
            <p className="rounded-xl border border-sea-amber/60 p-3 text-sm text-sea-amber">
              Demo mode: no shared database yet, so this screen shows boats launched in this browser plus any demo boats.
              Connect Supabase to see every phone.
            </p>
          )}
          {showDemo && (
            <button
              type="button"
              onClick={toggleDemo}
              disabled={demoBusy}
              className="min-h-[52px] w-full rounded-xl border-2 border-dashed border-neutral-500 text-base font-bold text-neutral-200 disabled:opacity-50"
            >
              {demoBusy ? "Working…" : demoOn ? "Remove demo boats" : "Add 3 demo boats (simulated)"}
            </button>
          )}
          {loadError && (
            <p className="rounded-xl border-2 border-sea-red p-3 text-base font-bold text-sea-red">
              Can&apos;t reach the database: {loadError}
            </p>
          )}

          {loaded && boats.length === 0 && (
            <div className="rounded-2xl border border-line p-5 text-center">
              <p className="text-xl font-bold">No boats on the water</p>
              <p className="mt-1 text-neutral-400">Boats appear here as soon as a crew taps LAUNCH BOAT.</p>
            </div>
          )}

          {boats.map((b) => (
            <BoatCard
              key={b.session.id}
              view={b}
              now={now}
              selected={selectedId === b.session.id}
              onSelect={() => select(b.session.id)}
              onMarkAshore={() => markAshore(b.session.id)}
            />
          ))}

          {reported.length > 0 && (
            <section className="rounded-2xl border-2 border-sea-amber p-3">
              <h2 className="text-base font-black text-sea-amber">Problems reported today ({reported.length})</h2>
              <ul className="mt-2 space-y-2 text-sm">
                {reported.map((s) => (
                  <li key={s.id}>
                    <span className="font-bold">{s.boat_name}</span> · {s.cox_name}
                    {s.ashore_checks_at ? ` · ${fmtClock(s.ashore_checks_at)}` : ""}
                    <ul className="ml-4 list-disc text-sea-amber">
                      {s.problems?.map((p) => <li key={p}>{p}</li>)}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {ended.length > 0 && (
            <details className="rounded-2xl border border-line p-3">
              <summary className="cursor-pointer text-base font-bold text-neutral-300">
                Back ashore today ({ended.length})
              </summary>
              <ul className="tnum mt-2 space-y-1 text-sm text-neutral-300">
                {ended.map((s) => (
                  <li key={s.id}>
                    {s.boat_name} · {s.cox_name} · back {s.ended_at ? fmtClock(s.ended_at) : "—"} (
                    {ENDED_BY[s.ended_by ?? ""] ?? "—"}) ·{" "}
                    {s.ashore_checks_at ? (
                      <span className="text-sea-green">end checks ✓</span>
                    ) : (
                      <span className="text-sea-amber">end checks not done</span>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </aside>
      </div>

      <EmergencyStrip />
    </div>
  );
}
