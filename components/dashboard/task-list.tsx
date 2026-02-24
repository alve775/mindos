"use client"

import { toggleTaskStatus } from "@/app/actions/task"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { toggleTaskStatusLocal } from "@/lib/dataStore"

// I'll implement a simple Checkbox here or just use a Button for now if Checkbox is missing.
// I'll create Checkbox component in next step.

import { cn } from "@/lib/utils"

type TaskListItem = {
  id: string
  title: string
  status: "todo" | "doing" | "done"
  priority: number
  category?: string | null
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

  return (
    <div className="flex items-center space-x-2 border p-3 rounded-md">
       <input 
         type="checkbox" 
         checked={task.status === 'done'} 
         onChange={handleToggle}
         className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
       />
       <div className="flex-1 space-y-1">
         <p className={cn("text-sm font-medium leading-none", task.status === 'done' && "line-through text-muted-foreground")}>
            {task.title}
         </p>
         <div className="flex gap-2">
            <Badge variant="outline" className="text-[10px]">P{task.priority}</Badge>
            {task.category && <span className="text-[10px] text-muted-foreground">{task.category}</span>}
         </div>
       </div>
    </div>
  )
}

export function TaskList({ tasks }: { tasks: TaskListItem[] }) {
    if (tasks.length === 0) {
        return <div className="text-sm text-muted-foreground">No tasks for today. Great job!</div>
    }

    return (
        <div className="space-y-2">
            {tasks.map(task => (
                <TaskItem key={task.id} task={task} />
            ))}
        </div>
    )
}
