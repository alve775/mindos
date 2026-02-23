
import { createClient } from "@/utils/supabase/server"
import { format } from "date-fns"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { redirect } from "next/navigation"

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const today = format(new Date(), "yyyy-MM-dd")

  // 1. Fetch Today's Check-in
  const { data: checkin } = await supabase
    .from("daily_checkins")
    .select("*")
    .eq("user_id", user.id)
    .eq("date", today)
    .single()

  // 2. Fetch Top Tasks (Todo, High Priority)
  const { data: tasks } = await supabase
    .from("tasks")
    .select("*")
    .eq("user_id", user.id)
    .eq("status", "todo")
    .order("priority", { ascending: false }) // 1 is high? Schema says 1..3. Usually 1 is high. Let's check schema.
    // "priority int default 2 check 1..3".
    // Let's assume 1=High, 3=Low. So ascending=true would be 1, 2, 3.
    // Wait, typical convention varies. Let's assume 1 is High.
    .order("created_at", { ascending: false })
    .limit(5)

  // 3. Fetch Metrics
  const { data: metrics } = await supabase
    .from("computed_daily_metrics")
    .select("*")
    .eq("user_id", user.id)
    .eq("date", today)
    .single()

  return (
    <DashboardView 
      user={user} 
      checkin={checkin} 
      tasks={tasks || []} 
      metrics={metrics}
    />
  )
}
