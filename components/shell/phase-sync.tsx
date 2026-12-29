"use client"

import { useEffect } from "react"
import { getSkyPhase, isDarkPhase } from "@/lib/day-state"

// Keeps the sky in step with the clock while a page stays open (e.g. 16:59 → 17:00 turns dark).
export function PhaseSync() {
  useEffect(() => {
    const apply = () => {
      const phase = getSkyPhase(new Date().getHours())
      const root = document.documentElement
      if (root.dataset.phase !== phase) root.dataset.phase = phase
      root.classList.toggle("dark", isDarkPhase(phase))
    }
    apply()
    const id = setInterval(apply, 60_000)
    return () => clearInterval(id)
  }, [])
  return null
}
