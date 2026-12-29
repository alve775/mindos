"use client"

import { useEffect, useSyncExternalStore } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { AccountLinks } from "@/components/guest/account-links"
import { useGuestMode } from "@/components/guest-mode-provider"
import { ThemeButton } from "@/components/shell/theme-control"
import { useLocalDate } from "@/components/shell/use-local-date"
import { confirmModeSwitch } from "@/components/guest/use-mode-guard"
import {
  exitDemoMode,
  getGuestViewMode,
  refreshDemoIfStale,
  restoreDemo,
  stripDemoParamFromUrl,
  subscribe,
} from "@/lib/dataStore"
import { tryGuestMutation } from "@/lib/guest-storage-feedback"

const subscribeNever = () => () => {}
const isClient = () => true
const isServer = () => false

export function DemoBanner({ serverToday }: { serverToday: string }) {
  const guest = useGuestMode()
  const hydrated = useSyncExternalStore(subscribeNever, isClient, isServer)
  const viewMode = useSyncExternalStore(subscribe, getGuestViewMode, () => "personal")
  const today = useLocalDate(serverToday)

  useEffect(() => {
    if (!guest || !hydrated || viewMode !== "demo") return
    refreshDemoIfStale(today)
    // Wait for the router to finish starting, or it restores the address it loaded with
    const id = setTimeout(stripDemoParamFromUrl, 0)
    return () => clearTimeout(id)
  }, [guest, hydrated, viewMode, today])

  if (!guest || !hydrated || viewMode !== "demo") return null

  function handleResetDemo() {
    if (!confirmModeSwitch()) return
    if (!tryGuestMutation(restoreDemo).success) return
    toast.success("Sample data restored")
  }

  return (
    <div
      role="region"
      aria-label="Demo mode"
      className="panel mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[18px] px-4 py-2.5 text-sm"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="inline-flex shrink-0 items-center rounded-full bg-focus/15 px-2.5 py-0.5 text-xs font-semibold text-[var(--focus-text)]">
          Demo
        </span>
        <p className="text-muted-foreground">
          You&apos;re exploring sample data. Your own data stays separate.
        </p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" size="sm" className="h-9" onClick={handleResetDemo}>
          Reset sample data
        </Button>
        <ThemeButton />
        <Button type="button" size="sm" className="h-9" onClick={() => { if (confirmModeSwitch()) exitDemoMode() }}>
          Use it myself
        </Button>
        <AccountLinks />
      </div>
    </div>
  )
}
