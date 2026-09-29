"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"

import { cn } from "@/lib/utils"
import { signOut } from "@/app/actions/auth"
import { updateSettings } from "@/lib/dataStore"

const sidebarItems = [
  { href: "/dashboard", label: "Today" },
  { href: "/journal", label: "Journal" },
  { href: "/tasks", label: "Tasks" },
  { href: "/focus", label: "Focus" },
  { href: "/insights", label: "Insights" },
  { href: "/settings", label: "Settings" },
]

type SidebarProps = React.HTMLAttributes<HTMLDivElement>

const logoutClass =
  "text-left text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"

export function Sidebar({ className }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"

  return (
    <div className={cn("flex h-full flex-col px-7 py-9", className)}>
      <Link
        href="/dashboard"
        className="text-xs font-medium uppercase tracking-[0.18em] text-foreground rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        MindOS
      </Link>

      <nav aria-label="Main" className="mt-12 flex flex-col gap-1">
        {sidebarItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/")
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "-ml-3 border-l-2 py-1.5 pl-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-r-sm",
                isActive
                  ? "border-clay font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </Link>
          )
        })}
      </nav>

      <div className="mt-auto">
        {guest ? (
          <button
            className={logoutClass}
            onClick={() => {
              updateSettings({ profileName: "guest" })
              router.push("/")
            }}
          >
            Log out
          </button>
        ) : (
          <form action={async () => {
            await signOut()
          }}>
            <button type="submit" className={logoutClass}>
              Log out
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
