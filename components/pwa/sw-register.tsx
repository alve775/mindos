"use client"

import { useEffect } from "react"

/** Registers the service worker after hydration. Only runs in production or when SW is available. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // SW registration failed — not critical, silently ignore
      })
    }
  }, [])

  return null
}
