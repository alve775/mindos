import { TasksView } from "@/components/tasks/tasks-view"

export const metadata = {
  title: "Tasks — MindOS",
  description: "Manage your to-dos with priority levels and categories.",
}

export default function TasksPage() {
  return <TasksView initialTasks={[]} />
}
