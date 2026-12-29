"use client"

import { useEffect, useRef } from "react"
import { registerModeGuard, unsavedBeforeSwitch, type ModeGuard } from "@/lib/dataStore"

// Tells the store about unfinished work on this page. The latest callbacks are always used.
export function useModeGuard(guard: ModeGuard) {
  const latest = useRef(guard)
  useEffect(() => {
    latest.current = guard
  })
  useEffect(() => registerModeGuard({
    unsaved: () => latest.current.unsaved(),
    discard: () => latest.current.discard?.(),
  }), [])
}

// Ask only when something would be lost.
export function confirmModeSwitch() {
  const unsaved = unsavedBeforeSwitch()
  return !unsaved || window.confirm(`${unsaved} will be lost. Continue?`)
}
