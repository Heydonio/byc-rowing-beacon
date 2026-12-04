"use client";

import { useEffect } from "react";
import { withBase } from "@/lib/basePath";

/**
 * Caches the app shell so that if the phone reloads the tab out of signal,
 * the beacon screen still opens. Production builds only.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(withBase("/sw.js"), { scope: withBase("/") }).catch(() => {
      /* not fatal: the app still works online */
    });
  }, []);
  return null;
}
