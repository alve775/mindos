
import { createClient } from "@/utils/supabase/server"
import { format } from "date-fns"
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

  const today = format(new Date(), "yyyy-MM-dd")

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

  return (
    <DashboardView 
      user={user || ({ email: "guest" } as { email?: string | null })} 
      checkin={checkin} 
      tasks={tasks || []} 
      metrics={metrics}
    />
  )
}
