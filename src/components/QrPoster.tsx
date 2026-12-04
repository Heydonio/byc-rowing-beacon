"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { CLUB, EMERGENCY_TEXT } from "@/config/clubData";
import { withBase } from "@/lib/basePath";

const STEPS = [
  { n: "1", title: "Scan this QR code", body: "Use your phone camera. No app, no account, no password." },
  { n: "2", title: "Pick your boat & tap LAUNCH", body: "Choose boat, cox and crew, then tap the big green button." },
  { n: "3", title: "Tap BACK ASHORE when finished", body: "Keep the screen unlocked in the pouch until then." },
];

export default function QrPoster() {
  const [url, setUrl] = useState(() => `${window.location.origin}${withBase("/")}`);

  return (
    <div className="min-h-dvh bg-white text-black">
      <div className="no-print flex flex-wrap items-end gap-3 border-b border-neutral-300 bg-neutral-100 p-4">
        <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-sm font-semibold">
          Address the QR code opens
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="min-h-[44px] rounded-lg border-2 border-neutral-400 px-3 text-base"
          />
        </label>
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-[44px] rounded-lg bg-black px-5 text-base font-bold text-white"
        >
          Print poster
        </button>
        <Link href="/" className="min-h-[44px] content-center px-2 text-base font-semibold underline">
          Back to app
        </Link>
      </div>

      <main className="mx-auto flex max-w-[190mm] flex-col items-center gap-6 px-6 py-8 text-center print:py-0">
        <p className="text-xl font-bold uppercase">{CLUB.name}</p>
        <h1 className="text-5xl font-black leading-tight sm:text-6xl">Rowing? Scan before you launch</h1>

        <div className="rounded-3xl border-[6px] border-black p-4">
          <QRCodeSVG value={url || " "} size={320} level="M" marginSize={1} className="h-auto w-[min(70vw,95mm)]" />
        </div>
        <p className="break-all text-lg font-semibold">{url}</p>

        <ol className="grid w-full gap-4 text-left sm:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="rounded-2xl border-4 border-black p-4">
              <p className="text-5xl font-black leading-none">{s.n}</p>
              <p className="mt-2 text-xl font-black leading-tight">{s.title}</p>
              <p className="mt-1 text-base">{s.body}</p>
            </li>
          ))}
        </ol>

        <p className="text-base">
          This helps shore cover see where you are. It does not replace a VHF radio, a safety brief or the club&apos;s
          signing-out procedure.
        </p>
        <p className="w-full rounded-xl bg-black px-4 py-3 text-lg font-black text-white print:border-4 print:border-black print:bg-white print:text-black">
          {EMERGENCY_TEXT}
        </p>
      </main>
    </div>
  );
}
