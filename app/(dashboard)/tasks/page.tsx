
import { createClient } from "@/utils/supabase/server"
import { TasksView } from "@/components/tasks/tasks-view"

export default async function TasksPage() {
  const authDisabled =
    process.env.AUTH_DISABLED === "true" ||
    process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user && !authDisabled) {
    return <p className="mx-auto max-w-3xl text-muted-foreground">Please log in to see your tasks.</p>
  }

  const { data: tasks } = user
    ? await supabase
        .from("tasks")
        .select("*")
        .eq("user_id", user.id)
        .order("priority", { ascending: true })
        .order("due_date", { ascending: true })
    : { data: [] }

  return <TasksView initialTasks={tasks || []} />
}
