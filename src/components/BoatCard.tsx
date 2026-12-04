"use client";

import { useEffect, useState } from "react";
import { BEACON } from "@/config/clubData";
import type { BoatView } from "@/lib/boatState";
import { formatDDM } from "@/lib/geo";
import { fmtAgo, fmtClock } from "@/lib/time";

const TONE = {
  ok: { card: "border-line", chip: "bg-sea-green text-black" },
  warn: { card: "border-sea-amber", chip: "bg-sea-amber text-black" },
  alert: { card: "border-sea-red byc-alert", chip: "bg-sea-red text-white" },
};

export default function BoatCard({
  view,
  now,
  selected,
  onSelect,
  onMarkAshore,
}: {
  view: BoatView;
  now: number;
  selected: boolean;
  onSelect: () => void;
  onMarkAshore: () => Promise<void>;
}) {
  const s = view.session;
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 5_000);
    return () => clearTimeout(t);
  }, [confirm]);

  const markAshore = async () => {
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onMarkAshore();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update. Try again.");
      setBusy(false);
      setConfirm(false);
    }
  };

  const tone = TONE[view.tone];
  const hasFix = s.last_lat != null && s.last_lng != null;
  const lowBattery = s.last_battery_pct != null && s.last_battery_pct < BEACON.lowBatteryPct;

  return (
    <article className={`rounded-2xl border-2 bg-panel p-4 ${tone.card} ${selected ? "outline outline-2 outline-white" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-2xl font-black leading-tight">{s.boat_name}</h3>
        <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-black ${tone.chip}`}>{view.label}</span>
      </div>

      <dl className="tnum mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-base">
        <div>
          <dt className="text-xs text-neutral-500">Cox</dt>
          <dd className="font-semibold">{s.cox_name}</dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500">Crew aboard</dt>
          <dd className="font-semibold">{s.crew_count}</dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500">Speed</dt>
          <dd className="font-semibold">{s.last_speed_knots != null ? `${s.last_speed_knots.toFixed(1)} kt` : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500">Battery</dt>
          <dd className={`font-semibold ${lowBattery ? "text-sea-amber" : ""}`}>
            {s.last_battery_pct != null ? `${s.last_battery_pct}%` : "n/a"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500">Launched</dt>
          <dd className="font-semibold">{fmtClock(s.launched_at)}</dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500">Due back</dt>
          <dd className={`font-semibold ${view.overdue ? "text-sea-red" : ""}`}>{fmtClock(s.expected_return_at)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs text-neutral-500">Last ping</dt>
          <dd className={`font-semibold ${view.stale ? "text-sea-amber" : ""}`}>
            {s.last_ping_at ? `Last ping ${fmtAgo(now - Date.parse(s.last_ping_at))}` : "No GPS position received yet"}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs text-neutral-500">Pre-launch checks</dt>
          <dd className={`font-semibold ${s.launch_checks?.length ? "text-sea-green" : "text-neutral-400"}`}>
            {s.launch_checks?.length ? `✓ All ${s.launch_checks.length} ticked before launch` : "Not recorded"}
          </dd>
        </div>
        {hasFix && (
          <div className="col-span-2">
            <dt className="text-xs text-neutral-500">Last position (for the Coastguard)</dt>
            <dd className="font-semibold">{formatDDM(s.last_lat as number, s.last_lng as number)}</dd>
          </div>
        )}
      </dl>

      {error && <p className="mt-3 text-sm font-bold text-sea-red">{error}</p>}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onSelect}
          disabled={!hasFix}
          className="min-h-[56px] rounded-xl border-2 border-neutral-500 text-base font-bold disabled:opacity-40"
        >
          {selected ? "Hide trail" : "Show trail"}
        </button>
        <button
          type="button"
          onClick={markAshore}
          disabled={busy}
          className={`min-h-[56px] rounded-xl text-base font-black ${
            confirm ? "bg-white text-black" : "bg-sea-green text-black"
          } disabled:opacity-50`}
        >
          {busy ? "Saving…" : confirm ? "Tap again to confirm" : "Mark Safely Ashore"}
        </button>
      </div>
    </article>
  );
}
