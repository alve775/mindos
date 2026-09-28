
import { createClient } from "@/utils/supabase/server"
import { getUserToday } from "@/lib/timezone-server"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { redirect } from "next/navigation"

export default async function DashboardPage() {
  const authDisabled =
    process.env.AUTH_DISABLED === "true" ||
    process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user && !authDisabled) {
    redirect("/login")
  }

  const today = await getUserToday()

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
        .order("priority", { ascending: false })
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
    />
  )
}
