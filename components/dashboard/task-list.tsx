"use client"

import { toggleTaskStatus } from "@/app/actions/task"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { toggleTaskStatusLocal } from "@/lib/dataStore"
import { cn } from "@/lib/utils"
import { CheckCircle2, Circle } from "lucide-react"

type TaskListItem = {
  id: string
  title: string
  status: "todo" | "doing" | "done"
  priority: number
  category?: string | null
}

const priorityConfig: Record<number, { label: string; color: string; bg: string }> = {
  1: { label: "High", color: "text-red-500", bg: "bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400" },
  2: { label: "Med", color: "text-amber-500", bg: "bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400" },
  3: { label: "Low", color: "text-emerald-500", bg: "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400" },
}

function TaskItem({ task }: { task: TaskListItem }) {
  async function handleToggle() {
    const guest =
      process.env.NEXT_PUBLIC_AUTH_DISABLED === "true" ||
      false
    if (guest) {
      toggleTaskStatusLocal(task.id)
      toast.success("Task updated")
      return
    }
    const result = await toggleTaskStatus(task.id, task.status)
    if (result.error) toast.error(result.error)
    else toast.success("Task updated")
  }

  const pri = priorityConfig[task.priority] || priorityConfig[3]

  return (
    <div
      className={cn(
        "flex items-center gap-3 p-3.5 rounded-xl transition-all duration-200 group",
        "hover:bg-muted/50 border border-transparent hover:border-border/50",
        task.status === "done" && "opacity-60"
      )}
    >
      <button
        onClick={handleToggle}
        className="flex-shrink-0 transition-transform duration-200 hover:scale-110"
      >
        {task.status === "done" ? (
          <CheckCircle2 className="h-5 w-5 text-primary" />
        ) : (
          <Circle className="h-5 w-5 text-muted-foreground/50 group-hover:text-primary/60 transition-colors" />
        )}
      </button>
      <div className="flex-1 min-w-0">
        <p className={cn(
          "text-sm font-medium leading-none truncate",
          task.status === "done" && "line-through text-muted-foreground"
        )}>
          {task.title}
        </p>
        <div className="flex items-center gap-2 mt-1.5">
          <Badge variant="outline" className={cn("text-[10px] h-5 px-1.5 border", pri.bg)}>
            {pri.label}
          </Badge>
          {task.category && (
            <span className="text-[10px] text-muted-foreground">{task.category}</span>
          )}
        </div>
      </div>
    </div>
  )
}

export function TaskList({ tasks }: { tasks: TaskListItem[] }) {
    if (tasks.length === 0) {
        return (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center mb-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-500" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">All caught up!</p>
            <p className="text-xs text-muted-foreground/70 mt-1">No pending tasks for today.</p>
          </div>
        )
    }

    return (
        <div className="space-y-1">
            {tasks.map(task => (
                <TaskItem key={task.id} task={task} />
            ))}
        </div>
    )
}
