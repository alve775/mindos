"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { BarChart, BookOpen, CheckSquare, Home, LogOut, Settings, Timer } from "lucide-react"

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
    <div className={cn("pb-12", className)}>
      <div className="space-y-4 py-4">
        <div className="px-3 py-2">
          <h2 className="mb-3 px-4 text-xl font-semibold tracking-tight">
            MindOS
          </h2>
          <div className="space-y-1">
            {sidebarItems.map((item) => (
              <Button
                key={item.href}
                variant={pathname === item.href ? "secondary" : "ghost"}
                className="w-full justify-start rounded-lg"
                asChild
              >
                <Link href={item.href}>
                  <item.icon className="mr-2 h-4 w-4" />
                  {item.label}
                </Link>
              </Button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-auto p-4">
        {guest ? (
          <Button
            variant="outline"
            className="w-full justify-start text-red-500 hover:text-red-500 hover:bg-red-50 rounded-lg"
            onClick={() => {
              updateSettings({ profileName: "guest" })
              router.push("/")
            }}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        ) : (
          <form action={async () => {
            await signOut()
          }}>
            <Button variant="outline" className="w-full justify-start text-red-500 hover:text-red-500 hover:bg-red-50 rounded-lg">
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
