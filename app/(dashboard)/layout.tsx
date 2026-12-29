import { Nav } from "@/components/shell/nav"
import { Sky } from "@/components/shell/sky"
import { DayModeSync } from "@/components/shell/day-mode-sync"
import { DemoBanner } from "@/components/guest/demo-banner"
import { ModeBoundary } from "@/components/guest/mode-boundary"
import { StorageNotice } from "@/components/guest/storage-notice"
import { createClient } from "@/utils/supabase/server"
import { getUserToday } from "@/lib/timezone-server"
import { isGuestMode } from "@/lib/auth-mode-server"
import { GuestModeProvider } from "@/components/guest-mode-provider"

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const guest = isGuestMode()
  const today = await getUserToday()
  // Signed-in hard-day state needs today's check-in on every page; guests read it in the browser
  let checkin = null
  if (!guest) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      checkin = (await supabase.from("daily_checkins").select("date, mood, stress, sleep_hours").eq("user_id", user.id).eq("date", today).maybeSingle()).data
    }
  }

  return (
    <GuestModeProvider guest={guest}>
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
        <DayModeSync serverCheckin={checkin} serverToday={today} />
      </div>
    </GuestModeProvider>
  )
}
