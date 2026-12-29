"use client"

import { useSyncExternalStore } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { useGuestMode } from "@/components/guest-mode-provider"
import { getGuestViewMode, subscribe } from "@/lib/dataStore"

// Its own key: the guest data schema rejects unknown fields
const SEEN_KEY = "mindos:storage-notice"
const listeners = new Set<() => void>()
let dismissed = false

function subscribeSeen(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function getSeen() {
  if (dismissed) return true
  try {
    return window.localStorage.getItem(SEEN_KEY) === "seen"
  } catch {
    return false
  }
}
function dismiss() {
  dismissed = true
  try {
    window.localStorage.setItem(SEEN_KEY, "seen")
  } catch {
    // Blocked storage: the notice stays hidden until the page is reloaded
  }
  listeners.forEach(listener => listener())
}

// Shown once to people using their own data without an account. Hidden in the demo.
export function StorageNotice() {
  const guest = useGuestMode()
  // Treated as seen on the server, so nothing flashes before the browser's answer is known
  const seen = useSyncExternalStore(subscribeSeen, getSeen, () => true)
  const viewMode = useSyncExternalStore(subscribe, getGuestViewMode, () => "personal")

  if (!guest || seen || viewMode !== "personal") return null

  return (
    <div
      role="region"
      aria-label="Where your data is saved"
      className="panel mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[18px] px-4 py-2.5 text-sm"
    >
      <p className="min-w-0 flex-1 basis-64 text-muted-foreground">
        <strong className="font-semibold text-foreground">Your entries are saved only in this browser.</strong>{" "}
        Clearing browser data deletes them. Export a backup from{" "}
        <Link href="/settings" className="text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">Settings</Link>.
      </p>
      <Button type="button" variant="outline" size="sm" className="h-9 shrink-0" onClick={dismiss}>
        Got it
      </Button>
    </div>
  )
}
