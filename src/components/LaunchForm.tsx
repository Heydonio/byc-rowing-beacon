"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BOATS,
  CLUB,
  COXES,
  CREW_OPTIONS,
  DEFAULT_DURATION_MINUTES,
  DURATION_OPTIONS,
  launchChecksFor,
} from "@/config/clubData";
import { enqueue, flushOutbox, pendingCount } from "@/lib/outbox";
import type { Store } from "@/lib/store";
import { fmtClock } from "@/lib/time";
import type { Session } from "@/lib/types";
import { uuid } from "@/lib/uuid";
import Checklist, { toggleIn } from "./Checklist";
import WeatherBanner from "./WeatherBanner";

const LAST_COX_KEY = "byc.lastCox";

function readLastCox(): string {
  try {
    const v = localStorage.getItem(LAST_COX_KEY) ?? "";
    return COXES.includes(v) ? v : "";
  } catch {
    return "";
  }
}

const pill = (on: boolean) =>
  `min-h-[72px] rounded-2xl border-2 text-2xl font-bold transition-colors ${
    on ? "border-white bg-white text-black" : "border-neutral-600 bg-panel text-white active:bg-neutral-800"
  }`;

export default function LaunchForm({
  store,
  sim,
  onLaunch,
}: {
  store: Store;
  sim: boolean;
  onLaunch: (session: Session) => void;
}) {
  const [boat, setBoat] = useState("");
  const [cox, setCox] = useState(readLastCox);
  const [crew, setCrew] = useState<number | null>(null);
  const [minutes, setMinutes] = useState(DEFAULT_DURATION_MINUTES);
  const [onWater, setOnWater] = useState<Session[]>([]);
  const [pending, setPending] = useState(pendingCount);
  const [step, setStep] = useState<"form" | "checks">("form");
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());

  // Finish sending anything left over from the last outing, and see which boats are already out.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      await flushOutbox(store);
      if (!alive) return;
      setPending(pendingCount());
      try {
        const active = await store.listActiveSessions();
        if (alive) setOnWater(active);
      } catch {
        /* offline: no warning shown */
      }
    };
    void load();
    const id = setInterval(load, 30_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [store]);

  const clash = boat ? onWater.find((s) => s.boat_name === boat) : undefined;
  const missing = [!boat && "boat", !cox && "cox", crew == null && "crew"].filter(Boolean) as string[];
  const ready = missing.length === 0;

  const checks = launchChecksFor(boat);
  const checksLeft = checks.filter((c) => !ticked.has(c)).length;

  const openChecks = () => {
    if (!ready) return;
    setTicked(new Set());
    setStep("checks");
    window.scrollTo(0, 0);
  };

  const launch = () => {
    if (!ready || crew == null || checksLeft > 0) return;
    const now = Date.now();
    const session: Session = {
      id: uuid(),
      boat_name: boat,
      cox_name: cox,
      crew_count: crew,
      planned_minutes: minutes,
      launched_at: new Date(now).toISOString(),
      expected_return_at: new Date(now + minutes * 60_000).toISOString(),
      status: "on_water",
      ended_at: null,
      ended_by: null,
      last_lat: null,
      last_lng: null,
      last_speed_knots: null,
      last_heading: null,
      last_battery_pct: null,
      last_ping_at: null,
      launch_checks: checks,
      ashore_checks: null,
      problems: null,
      ashore_checks_at: null,
    };
    try {
      localStorage.setItem(LAST_COX_KEY, cox);
    } catch {
      /* ignore */
    }
    enqueue({ kind: "session", session });
    void flushOutbox(store);
    onLaunch(session);
  };

  if (step === "checks") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
        <header className="pt-2">
          <h1 className="text-3xl font-black">Pre-launch checks</h1>
          <p className="text-lg text-neutral-400">
            {boat} · {cox} · {crew} aboard
          </p>
        </header>
        <p className={`text-xl font-bold ${checksLeft ? "text-sea-amber" : "text-sea-green"}`}>
          {checksLeft ? `${checksLeft} of ${checks.length} still to tick` : "All checks done"}
        </p>
        <Checklist items={checks} checked={ticked} onToggle={(i) => setTicked((s) => toggleIn(s, i))} />
        <button
          type="button"
          onClick={launch}
          disabled={checksLeft > 0}
          className="mt-2 min-h-[104px] w-full rounded-2xl bg-sea-green text-3xl font-black leading-tight tracking-tight text-black disabled:bg-neutral-800 disabled:text-neutral-500"
        >
          LAUNCH — START TRACKING
        </button>
        {checksLeft > 0 && <p className="-mt-2 text-center text-lg text-neutral-400">Tick every item to launch</p>}
        <button
          type="button"
          onClick={() => setStep("form")}
          className="min-h-[64px] w-full rounded-2xl border-2 border-neutral-600 text-xl font-bold"
        >
          Back
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between pt-2">
        <div>
          <p className="text-sm font-semibold text-neutral-400">{CLUB.name}</p>
          <h1 className="text-2xl font-black">Rowing launch</h1>
        </div>
        {sim && (
          <span className="rounded-lg border border-sea-amber px-2 py-1 text-xs font-bold text-sea-amber">
            SIMULATED GPS
          </span>
        )}
      </header>

      <WeatherBanner />

      <label className="flex flex-col gap-2">
        <span className="text-lg font-bold text-neutral-300">1 · Select boat</span>
        <select
          value={boat}
          onChange={(e) => setBoat(e.target.value)}
          className="big-select min-h-[72px] w-full rounded-2xl border-2 border-neutral-600 bg-panel px-5 text-2xl font-bold text-white focus:border-white focus:outline-none"
        >
          <option value="">Tap to choose boat</option>
          {BOATS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        {clash && (
          <span className="rounded-xl border border-sea-amber p-3 text-base text-sea-amber">
            {clash.boat_name} is already logged on the water since {fmtClock(clash.launched_at)}. If that
            outing has finished, shore cover can sign it off.
          </span>
        )}
      </label>

      <label className="flex flex-col gap-2">
        <span className="text-lg font-bold text-neutral-300">2 · Cox / lead rower</span>
        <select
          value={cox}
          onChange={(e) => setCox(e.target.value)}
          className="big-select min-h-[72px] w-full rounded-2xl border-2 border-neutral-600 bg-panel px-5 text-2xl font-bold text-white focus:border-white focus:outline-none"
        >
          <option value="">Tap to choose name</option>
          {COXES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-bold text-neutral-300">3 · Crew aboard (everyone in the boat)</legend>
        <div className="grid grid-cols-5 gap-2">
          {CREW_OPTIONS.map((n) => (
            <button key={n} type="button" aria-pressed={crew === n} onClick={() => setCrew(n)} className={pill(crew === n)}>
              {n}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-bold text-neutral-300">Planned time out</legend>
        <div className="grid grid-cols-2 gap-2">
          {DURATION_OPTIONS.map((d) => (
            <button
              key={d.minutes}
              type="button"
              aria-pressed={minutes === d.minutes}
              onClick={() => setMinutes(d.minutes)}
              className={pill(minutes === d.minutes)}
            >
              {d.label}
            </button>
          ))}
        </div>
      </fieldset>

      <button
        type="button"
        onClick={openChecks}
        disabled={!ready}
        className="mt-2 min-h-[104px] w-full rounded-2xl bg-sea-green text-4xl font-black tracking-tight text-black shadow-[0_0_0_4px_#000,0_0_0_6px_#22e06b] disabled:bg-neutral-800 disabled:text-neutral-500 disabled:shadow-none"
      >
        LAUNCH BOAT
      </button>
      <p className="-mt-2 text-center text-lg text-neutral-400">
        {ready ? "Next: quick safety checklist" : `Choose ${missing.join(", ")} to launch`}
      </p>

      {pending > 0 && (
        <p className="rounded-xl border border-sea-amber p-3 text-base text-sea-amber">
          {pending} update{pending === 1 ? "" : "s"} from your last outing still waiting to reach shore. They will
          send automatically when there is signal.
        </p>
      )}

      <footer className="mt-auto flex flex-col gap-3 border-t border-line pt-5 text-base text-neutral-400">
        {store.mode === "local" && (
          <p className="text-sm">
            Demo mode: no shared database is connected, so boats are saved on this phone only.
          </p>
        )}
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Link href="/shore" className="underline underline-offset-4">
            Shore cover dashboard
          </Link>
          <Link href="/qr" className="underline underline-offset-4">
            Boathouse QR poster
          </Link>
        </div>
      </footer>
    </main>
  );
}
