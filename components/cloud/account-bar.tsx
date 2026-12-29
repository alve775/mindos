"use client"

import { useEffect, useState, type MouseEvent } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { signOut } from "@/app/actions/auth"
import { confirmModeSwitch } from "@/components/guest/use-mode-guard"
import { ThemeRailButton } from "@/components/shell/theme-control"
import { Button } from "@/components/ui/button"
import { announceSignedOut, hasSignedOutElsewhere, otherTabsHaveUnsaved } from "@/lib/account-channel"

const SIGNED_OUT_URL = "/login?message=signed-out"

/** Says which journal this is, and removes private entries from every open tab after logging out. */
export function AccountBar({ email }: { email?: string }) {
  const [loggingOut, setLoggingOut] = useState(false)

  useEffect(() => {
    if (hasSignedOutElsewhere()) window.location.replace(SIGNED_OUT_URL)
    // The Back button can bring a page back exactly as it was left. Load it again so the session is checked.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener("pageshow", onPageShow)
    return () => window.removeEventListener("pageshow", onPageShow)
  }, [])

  async function logOut() {
    if (loggingOut || !confirmModeSwitch()) return
    setLoggingOut(true)
    try {
      if (otherTabsHaveUnsaved()) {
        const confirmed = window.confirm("Another MindOS tab may have unsaved journal text. Logging out will discard it. Log out anyway?")
        if (!confirmed) {
          setLoggingOut(false)
          return
        }
      }
      const result = await signOut()
      if (result.error === undefined) {
        announceSignedOut()
        window.location.replace(SIGNED_OUT_URL)
        return
      }
      toast.error(`Could not log out. ${result.error}`)
    } catch {
      toast.error("Could not log out. Please try again.")
    }
    setLoggingOut(false)
  }

  // Leaves with a new document, so account entries don't stay in this tab's memory
  function goToBrowserOnly(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a new document is the point
    if (confirmModeSwitch()) window.location.assign("/")
  }

  return (
    <div
      role="region"
      aria-label="Your account"
      className="panel mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[18px] px-4 py-2.5 text-sm"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="inline-flex shrink-0 items-center rounded-full bg-focus/15 px-2.5 py-0.5 text-xs font-semibold text-[var(--focus-text)]">
          Account
        </span>
        <p className="min-w-0 break-words text-muted-foreground">
          {email && <>Signed in as <span className="break-all text-foreground">{email}</span>. </>}
          This journal is saved to your account, separate from anything saved in this browser.
        </p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <ThemeRailButton
          className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          labelClassName="sr-only"
        />
        <Button asChild variant="ghost" size="sm" className="h-9">
          <Link href="/" prefetch={false} onClick={goToBrowserOnly}>Browser-only MindOS</Link>
        </Button>
        <Button type="button" variant="outline" size="sm" className="h-9" onClick={logOut} disabled={loggingOut}>
          {loggingOut ? "Logging out…" : "Log out"}
        </Button>
      </div>
    </div>
  )
}
