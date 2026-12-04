"use client";

import dynamic from "next/dynamic";
import Loading from "@/components/Loading";

// Browser-only: the app reads localStorage, GPS and the wake lock, none of which exist on the server.
const RowerApp = dynamic(() => import("@/components/RowerApp"), {
  ssr: false,
  loading: () => <Loading label="Loading launch screen…" />,
});

export default function Page() {
  return <RowerApp />;
}
