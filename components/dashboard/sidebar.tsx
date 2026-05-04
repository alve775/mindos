"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { BarChart, BookOpen, CheckSquare, Home, LogOut, Settings, Timer, Sparkles } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { signOut } from "@/app/actions/auth"
import { updateSettings } from "@/lib/dataStore"

const sidebarItems = [
  { href: "/dashboard", icon: Home, label: "Dashboard" },
  { href: "/journal", icon: BookOpen, label: "Journal" },
  { href: "/tasks", icon: CheckSquare, label: "Tasks" },
  { href: "/focus", icon: Timer, label: "Focus" },
  { href: "/insights", icon: BarChart, label: "Insights" },
  { href: "/settings", icon: Settings, label: "Settings" },
]

type SidebarProps = React.HTMLAttributes<HTMLDivElement>

export function Sidebar({ className }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* Logo */}
      <div className="px-6 py-6">
        <Link href="/dashboard" className="flex items-center gap-2.5 group">
          <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-[oklch(0.6_0.2_320)] shadow-md group-hover:shadow-lg transition-shadow">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-bold gradient-text tracking-tight">
            MindOS
          </span>
        </Link>
      </div>

      {/* Nav Items */}
      <nav className="flex-1 px-3 space-y-1">
        {sidebarItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/")
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group",
                isActive
                  ? "bg-primary/10 text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              )}
            >
              <item.icon className={cn(
                "h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-110",
                isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
              )} />
              <span>{item.label}</span>
              {isActive && (
                <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              )}
            </Link>
          )
        })}
      </nav>

      {/* Bottom Section */}
      <div className="px-3 pb-6 mt-auto">
        <div className="mb-3 mx-3 h-px bg-gradient-to-r from-transparent via-border to-transparent" />
        {guest ? (
          <button
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/8 transition-all duration-200"
            onClick={() => {
              updateSettings({ profileName: "guest" })
              router.push("/")
            }}
          >
            <LogOut className="h-[18px] w-[18px]" />
            <span>Logout</span>
          </button>
        ) : (
          <form action={async () => {
            await signOut()
          }}>
            <button
              type="submit"
              className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/8 transition-all duration-200"
            >
              <LogOut className="h-[18px] w-[18px]" />
              <span>Logout</span>
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
