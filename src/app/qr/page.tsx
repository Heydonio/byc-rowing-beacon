"use client";

import dynamic from "next/dynamic";
import Loading from "@/components/Loading";

const QrPoster = dynamic(() => import("@/components/QrPoster"), {
  ssr: false,
  loading: () => <Loading label="Loading poster…" />,
});

export default function QrPage() {
  return <QrPoster />;
}
