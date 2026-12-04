"use client";

import { useState } from "react";
import { clearActive, loadActive, saveActive, type ActiveBeacon } from "@/lib/activeSession";
import { getStore } from "@/lib/store";
import BeaconView from "./BeaconView";
import LaunchForm from "./LaunchForm";

export default function RowerApp() {
  const [store] = useState(getStore);
  // Add ?sim to the address to fake GPS movement for a demo on a laptop.
  const [sim] = useState(() => new URLSearchParams(window.location.search).has("sim"));
  const [active, setActive] = useState<ActiveBeacon | null>(loadActive);

  if (active) {
    return (
      <BeaconView
        key={active.session.id}
        initial={active}
        store={store}
        sim={sim}
        onFinished={() => {
          clearActive();
          setActive(null);
        }}
      />
    );
  }

  return (
    <LaunchForm
      store={store}
      sim={sim}
      onLaunch={(session) => {
        const next: ActiveBeacon = { session, phase: "tracking", distanceM: 0 };
        saveActive(next);
        setActive(next);
      }}
    />
  );
}
