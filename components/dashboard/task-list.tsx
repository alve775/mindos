"use client"

import { useGuestMode } from "@/components/guest-mode-provider"
import { useId, useState } from "react"
import Link from "next/link"
import { Check } from "lucide-react"
import { toast } from "sonner"
import { toggleTaskStatus } from "@/app/actions/task"
import { toggleTaskStatusLocal } from "@/lib/dataStore"
import { tryGuestMutation } from "@/lib/guest-storage-feedback"
import { cn } from "@/lib/utils"

type TaskListItem = {
  id: string
  title: string
  status: "todo" | "doing" | "done"
  priority: number
  category?: string | null
}

const HIGH_PRIORITY = 1

function TaskItem({ task }: { task: TaskListItem }) {
  const guest = useGuestMode()
  // The list is fed by a data source that may not re-render right after a toggle,
  // so the row keeps its own optimistic "done" state (null = follow the data).
  const [override, setOverride] = useState<boolean | null>(null)
  const done = override ?? task.status === "done"
  const priorityId = useId()
  const isHigh = task.priority === HIGH_PRIORITY

  async function handleToggle() {
    const next = !done
    setOverride(next)

    if (guest) {
      if (!tryGuestMutation(() => toggleTaskStatusLocal(task.id)).success) {
        setOverride(!next)
        return
      }
      toast.success("Task updated")
      return
    }

    // The action flips whatever status it is given, so hand it the status the row shows right now.
    const shownStatus = done ? "done" : task.status === "done" ? "todo" : task.status
    const result = await toggleTaskStatus(task.id, shownStatus)
    if (result.error) {
      setOverride(!next)
      toast.error(result.error)
    } else {
      toast.success("Task updated")
    }
  }

  return (
    <li className="-mx-3.5 flex items-center gap-3.5 rounded-[14px] px-3.5 py-1 hover:bg-panel">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-describedby={isHigh ? priorityId : undefined}
        onClick={handleToggle}
        className="group flex min-h-11 flex-1 items-center gap-3 rounded-sm py-2.5 text-left ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
            done
              ? "border-foreground bg-foreground text-background"
              : "border-input group-hover:border-foreground"
          )}
        >
          {done && <Check className="size-3" strokeWidth={3} />}
        </span>
        <span className={cn("text-[15px] leading-snug", done && "text-muted-foreground line-through")}>
          {task.title}
          {task.category && (
            <span className="block text-xs text-muted-foreground">{task.category}</span>
          )}
        </span>
      </button>
      {isHigh && (
        <span id={priorityId} className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--load)_18%,transparent)] px-2.5 py-0.5 text-xs font-semibold text-[var(--load-text)]">
          High
        </span>
      )}
    </li>
  )
}

export function TaskList({ tasks }: { tasks: TaskListItem[] }) {
  if (tasks.length === 0) {
    return (
      <div className="pt-4">
        <p className="text-[15px] text-muted-foreground">Nothing due today.</p>
        <Link
          href="/tasks"
          className="inline-flex min-h-11 items-center rounded-sm text-[15px] text-primary underline underline-offset-4 decoration-primary/40 ring-offset-background hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Add a task
        </Link>
      </div>
    )
  }

  return (
    <ul>
      {tasks.map(task => (
        <TaskItem key={task.id} task={task} />
      ))}
    </ul>
  )
}
