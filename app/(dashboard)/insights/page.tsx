import { isGuestMode } from "@/lib/auth-mode-server"
import { createClient } from "@/utils/supabase/server"
import { redirect } from "next/navigation"
import { InsightsView } from "@/components/insights/insights-view"
import { subDays, format, parseISO } from "date-fns"
import { getUserToday } from "@/lib/timezone-server"

export const metadata = {
  title: "Insights — MindOS",
  description: "Visualize your mood, sleep, focus, and cognitive load trends over time.",
}

export default async function InsightsPage() {
  const authDisabled = isGuestMode()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user && !authDisabled) redirect("/login")

  // Anchor the 30-day window to the user's local "today", not the server clock
  const today = await getUserToday()
  const last30DaysStr = format(subDays(parseISO(today), 30), "yyyy-MM-dd")

  const { data: checkins } = user
    ? await supabase
        .from("daily_checkins")
        .select("date, mood, stress, sleep_hours, energy")
        .eq("user_id", user.id)
        .gte("date", last30DaysStr)
        .order("date", { ascending: true })
    : { data: [] }

  const { data: metrics } = user
    ? await supabase
        .from("computed_daily_metrics")
        .select("date, load_score, total_focus_minutes")
        .eq("user_id", user.id)
        .gte("date", last30DaysStr)
        .order("date", { ascending: true })
    : { data: [] }

  // Merge Data
  // Create a map of date -> data
  const dataMap = new Map()

  // Initialize with last 30 days empty? Optional, but good for charts.
  // For MVP, just use available data points.
  
  checkins?.forEach(c => {
      if (!dataMap.has(c.date)) dataMap.set(c.date, {})
      Object.assign(dataMap.get(c.date), c)
  })

  metrics?.forEach(m => {
      if (!dataMap.has(m.date)) dataMap.set(m.date, {})
      Object.assign(dataMap.get(m.date), m)
  })

  const mergedData = Array.from(dataMap.entries()).map(([date, values]) => ({
      date,
      ...values
  })).sort((a, b) => a.date.localeCompare(b.date))

  return <InsightsView data={mergedData} guestMode={authDisabled} />
}
