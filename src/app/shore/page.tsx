"use client";

import dynamic from "next/dynamic";
import Loading from "@/components/Loading";

// Leaflet touches `window` as soon as it loads, so the dashboard renders in the browser only.
const ShoreApp = dynamic(() => import("@/components/ShoreApp"), {
  ssr: false,
  loading: () => <Loading label="Loading shore cover…" />,
});

export default function ShorePage() {
  return <ShoreApp />;
}
