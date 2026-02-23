
import { createClient } from "@/utils/supabase/server"
import { TasksView } from "@/components/tasks/tasks-view"

export default async function TasksPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) return <div>Please login</div>

  const { data: tasks } = await supabase
    .from("tasks")
    .select("*")
    .eq("user_id", user.id)
    .order("priority", { ascending: true }) // 1 is High
    .order("due_date", { ascending: true })

  return <TasksView initialTasks={tasks || []} />
}
