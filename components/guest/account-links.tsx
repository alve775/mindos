"use client"

import Link from "next/link"
import { confirmModeSwitch } from "@/components/guest/use-mode-guard"

const linkClass =
  "inline-flex min-h-9 items-center rounded-sm text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"

// The way from browser-only pages to an account. Never prefetched: the login page asks Neon Auth who is
// signed in, and browser-only pages must not cause that until someone chooses to go.
export function AccountLinks() {
  // Leaving drops this page's unsaved text, so ask first. Opening a link in a new tab loses nothing and doesn't ask.
  const askFirst = (event: { preventDefault: () => void }) => {
    if (!confirmModeSwitch()) event.preventDefault()
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-3">
      <Link href="/login" prefetch={false} onNavigate={askFirst} className={linkClass}>Log in</Link>
      <Link href="/signup" prefetch={false} onNavigate={askFirst} className={linkClass}>Sign up</Link>
    </span>
  )
}
