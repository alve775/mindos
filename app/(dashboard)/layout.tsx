import { Nav } from "@/components/shell/nav"
import { Sky } from "@/components/shell/sky"
import { DayModeSync } from "@/components/shell/day-mode-sync"
import { DemoBanner } from "@/components/guest/demo-banner"
import { ModeBoundary } from "@/components/guest/mode-boundary"
import { StorageNotice } from "@/components/guest/storage-notice"
import { getUserToday } from "@/lib/timezone-server"
import { GuestModeProvider } from "@/components/guest-mode-provider"

// Everything here is browser-only, even for someone with an account: no auth or database calls.
// The account journal is under /app.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const today = await getUserToday()

  return (
    <GuestModeProvider guest>
      <div className="relative min-h-screen lg:grid lg:grid-cols-[76px_minmax(0,1fr)]">
        <Nav />
        <main className="relative min-w-0 pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-0">
          <Sky className="dashboard-sky h-[560px]" />
          {/* One shared column so every page title starts at the same edge */}
          <div className="relative mx-auto max-w-[1160px] px-[18px] py-7 md:px-10 lg:py-11">
            <DemoBanner serverToday={today} />
            <StorageNotice />
            <ModeBoundary>{children}</ModeBoundary>
          </div>
        </main>
        <DayModeSync serverCheckin={null} serverToday={today} />
      </div>
    </GuestModeProvider>
  )
}
