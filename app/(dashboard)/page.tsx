import { isGuestMode } from "@/lib/auth-mode-server"
import { createClient } from "@/utils/supabase/server"
import { getUserToday } from "@/lib/timezone-server"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { redirect } from "next/navigation"
import { buildWeek, checkinStreak, lastNDates } from "@/lib/day-state"

export const metadata = {
  title: "Today — MindOS",
  description: "Your daily overview: check-in, cognitive load score, focus progress, and upcoming tasks.",
}

export default async function DashboardPage() {
  const today = await getUserToday()
  if (isGuestMode()) {
    return (
      <DashboardView
        user={{ email: "guest" }}
        checkin={null}
        tasks={[]}
        metrics={null}
        week={buildWeek(today, {}, {})}
        streak={0}
        focusMinutesToday={0}
        serverToday={today}
        checkinDates={[]}
      />
    )
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }
  // 85 days covers the 12-week streak calendar (84 days) plus today.
  const since = lastNDates(today, 85)[0]
  const weekStart = lastNDates(today, 7)[0]

  const { data: recentCheckins } = user
    ? await supabase.from("daily_checkins").select("date, sleep_hours").eq("user_id", user.id).gte("date", since).lte("date", today)
    : { data: [] as { date: string; sleep_hours: number | null }[] }

  const { data: weekMetrics } = user
    ? await supabase.from("computed_daily_metrics").select("date, load_score, total_focus_minutes").eq("user_id", user.id).gte("date", weekStart).lte("date", today)
    : { data: [] as { date: string; load_score: number | null; total_focus_minutes: number | null }[] }

  const loadByDate = Object.fromEntries((weekMetrics ?? []).filter(m => m.load_score != null).map(m => [m.date, m.load_score as number]))
  const sleepByDate = Object.fromEntries((recentCheckins ?? []).filter(c => c.sleep_hours != null).map(c => [c.date, Number(c.sleep_hours)]))
  const week = buildWeek(today, loadByDate, sleepByDate)
  const streak = checkinStreak((recentCheckins ?? []).map(c => c.date), today)
  const focusMinutesToday = (weekMetrics ?? []).find(m => m.date === today)?.total_focus_minutes ?? 0

  const checkin = user
    ? (await supabase
        .from("daily_checkins")
        .select("*")
        .eq("user_id", user.id)
        .eq("date", today)
        .single()).data
    : null

  const tasks = user
    ? (await supabase
        .from("tasks")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "todo")
        .order("priority", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(5)).data
    : []

  const metrics = user
    ? (await supabase
        .from("computed_daily_metrics")
        .select("*")
        .eq("user_id", user.id)
        .eq("date", today)
        .single()).data
    : null

  const profile = user
    ? (await supabase
        .from("users")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle()).data
    : null

  return (
    <DashboardView 
      user={user ? { email: user.email, fullName: profile?.full_name ?? null } : { email: "guest" }} 
      checkin={checkin} 
      tasks={tasks || []} 
      metrics={metrics}
      week={week}
      streak={streak}
      focusMinutesToday={focusMinutesToday}
      serverToday={today}
      checkinDates={(recentCheckins ?? []).map(c => c.date)}
    />
  )
}
