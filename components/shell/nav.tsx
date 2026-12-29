"use client"

import { useGuestMode } from "@/components/guest-mode-provider"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import Link from "next/link"
import { unstable_rethrow, usePathname } from "next/navigation"
import { Activity, BookOpen, CircleCheck, LogOut, Settings2, SunMedium, Timer, UserRound } from "lucide-react"
import { cn } from "@/lib/utils"
import { signOut } from "@/app/actions/auth"
import { ThemeRailButton } from "@/components/shell/theme-control"

const ITEMS = [
  { href: "/dashboard", label: "Today", icon: SunMedium },
  { href: "/focus", label: "Focus", icon: Timer },
  { href: "/tasks", label: "Tasks", icon: CircleCheck },
  { href: "/journal", label: "Journal", icon: BookOpen },
  { href: "/insights", label: "Insights", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings2 },
]

const itemClass =
  "group relative grid size-11 place-items-center rounded-[14px] text-[var(--text-3)] transition-colors hover:bg-panel hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"

// Desktop: a 76px icon rail. Phones: the same icons as a bottom tab bar. Every icon has a label.
export function Nav() {
  const pathname = usePathname()
  const guest = useGuestMode()
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/") || (href === "/dashboard" && pathname === "/")

  const [loggingOut, setLoggingOut] = useState(false)
  const logoutLock = useRef(false)

  async function logOut() {
    if (logoutLock.current) return
    logoutLock.current = true
    setLoggingOut(true)
    try {
      const result = await signOut()
      if (result?.error) toast.error(`Could not log out: ${result.error}`)
      else window.location.replace("/login?message=signed-out")
    } catch (error) {
      unstable_rethrow(error)
      toast.error("Could not log out. Please try again.")
    } finally {
      logoutLock.current = false
      setLoggingOut(false)
    }
  }

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(68px+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] items-center justify-around border-t border-edge bg-page/70 px-2 backdrop-blur-xl lg:sticky lg:top-0 lg:h-screen lg:w-[76px] lg:flex-col lg:justify-start lg:gap-1.5 lg:border-t-0 lg:border-r lg:py-6 lg:pb-6"
    >
      <Link href="/dashboard" aria-label="MindOS home" className="mb-6 hidden size-11 place-items-center rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] lg:grid"
        style={{ background: "conic-gradient(from 200deg, var(--focus), var(--sleep), var(--load), var(--mood), var(--focus))" }}>
        <span className="size-[26px] rounded-[9px] bg-page" />
      </Link>
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isActive(href)
        return (
          <Link key={href} href={href} aria-label={label} aria-current={active ? "page" : undefined}
            className={cn(itemClass, active && "bg-panel text-foreground shadow-[inset_0_0_0_1px_var(--edge)]")}>
            <Icon className="size-5" strokeWidth={1.7} aria-hidden="true" />
            <span className="pointer-events-none absolute left-14 hidden whitespace-nowrap rounded-lg bg-panel-raised px-2.5 py-1 text-sm text-foreground opacity-0 shadow-[inset_0_0_0_1px_var(--edge)] transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 lg:block">
              {label}
            </span>
          </Link>
        )
      })}
      <ThemeRailButton
        className={cn(itemClass, "hidden lg:mt-auto lg:grid")}
        labelClassName="pointer-events-none absolute left-14 whitespace-nowrap rounded-lg bg-panel-raised px-2.5 py-1 text-sm text-foreground opacity-0 shadow-[inset_0_0_0_1px_var(--edge)] transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      />
      {/* Guests have no account to manage, and Settings already has its own icon above */}
      {!guest && <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Account menu" className={cn(itemClass, "hidden lg:grid") }>
            <span className="grid size-9 place-items-center rounded-full bg-panel shadow-[inset_0_0_0_1px_var(--edge)]">
              <UserRound className="size-5" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <span className="pointer-events-none absolute left-14 whitespace-nowrap rounded-lg bg-panel-raised px-2.5 py-1 text-sm text-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Account</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="end" sideOffset={14} className="w-52 rounded-[14px] p-1.5">
          <DropdownMenuLabel>Your account</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild className="min-h-11 rounded-xl">
            <Link href="/settings"><Settings2 className="mr-2 size-4" aria-hidden="true" />Settings</Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={e => { e.preventDefault(); return logOut() }} disabled={loggingOut} className="min-h-11 rounded-xl">
            <LogOut className="mr-2 size-4" aria-hidden="true" />{loggingOut ? "Logging out…" : "Log out"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>}
    </nav>
  )
}
