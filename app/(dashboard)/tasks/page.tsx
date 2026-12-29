import { isGuestMode } from "@/lib/auth-mode-server"
import { createClient } from "@/utils/supabase/server"
import { redirect } from "next/navigation"
import { TasksView } from "@/components/tasks/tasks-view"

export const metadata = {
  title: "Tasks — MindOS",
  description: "Manage your to-dos with priority levels and categories.",
}

export default async function TasksPage() {
  const authDisabled = isGuestMode()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user && !authDisabled) redirect("/login")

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
