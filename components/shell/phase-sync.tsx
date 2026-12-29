"use client"

import { useEffect } from "react"
import { applyTheme, subscribeTheme } from "@/lib/theme"

// Keeps the sky in step with the clock and the Appearance choice while a page stays open
// (in Auto, 16:59 → 17:00 turns dark). Also follows a choice made in another tab.
export function PhaseSync() {
  useEffect(() => {
    applyTheme()
    const id = setInterval(applyTheme, 60_000)
    const unsubscribe = subscribeTheme(applyTheme)
    return () => {
      clearInterval(id)
      unsubscribe()
    }
  }, [])
  return null
}
