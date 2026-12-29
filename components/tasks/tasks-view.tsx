"use client"

import { useGuestMode } from "@/components/guest-mode-provider"
import { Fragment, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { createTask, deleteTask, updateTask, toggleTaskStatus } from "@/app/actions/task"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { toast } from "sonner"
import { format } from "date-fns"
import { cn } from "@/lib/utils"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { addTask as addTaskLocal, deleteTaskLocal, listTasks as listTasksLocal, subscribe, toggleTaskStatusLocal, updateTaskLocal } from "@/lib/dataStore"
import { tryGuestMutation } from "@/lib/guest-storage-feedback"
import type { Task as GuestTask } from "@/lib/dataStore"

type TaskStatus = "todo" | "doing" | "done"

type DerivedTask = {
  id: string
  title: string
  description: string
  priority: "low" | "med" | "high"
  dueDate?: string | null
  status: "open" | "done"
  estimatedMinutes?: number | null
  category?: string | null
}

interface TasksViewProps {
  initialTasks: Array<{
    id: string
    title: string
    status: TaskStatus
    priority: number
    category?: string | null
    due_date?: string | null
  }>
}

const FILTERS = [
  { value: "all", label: "All" },
  { value: "today", label: "Today" },
  { value: "overdue", label: "Overdue" },
  { value: "completed", label: "Completed" },
] as const

type FilterValue = (typeof FILTERS)[number]["value"]

const PRIORITY_OPTIONS = [
  { value: "1", label: "High" },
  { value: "2", label: "Medium" },
  { value: "3", label: "Low" },
] as const

// components/ui/calendar.tsx still carries react-day-picker v8 class keys while v9 is installed, so the grid
// renders unstyled. These v9 keys restyle it here, using only class names (no hard-coded colors).
// The server stores "general" when no category is given; don't show that default as if the user chose it.
function visibleCategory(category?: string | null) {
  const trimmed = category?.trim()
  if (!trimmed || trimmed.toLowerCase() === "general") return null
  return trimmed
}

function TaskMeta({ task, overdue }: { task: DerivedTask; overdue: boolean }) {
  const parts: React.ReactNode[] = []
  parts.push(
    <span key="priority" className={cn(
      "whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
      task.priority === "high" ? "bg-load/15 text-[var(--load-text)]"
        : task.priority === "med" ? "bg-mood/15 text-[var(--mood-text)]"
        : "bg-muted text-muted-foreground"
    )}>
      {task.priority === "high" ? "High" : task.priority === "med" ? "Medium" : "Low"} priority
    </span>
  )

  if (task.dueDate) {
    const date = format(new Date(task.dueDate), "MMM d")
    parts.push(
      overdue ? (
        <span key="due" className="whitespace-nowrap">
          <span className="font-medium text-foreground">Overdue</span> since <time dateTime={task.dueDate}>{date}</time>
        </span>
      ) : (
        <span key="due" className="whitespace-nowrap">
          Due <time dateTime={task.dueDate}>{date}</time>
        </span>
      )
    )
  }

  if (task.estimatedMinutes) {
    parts.push(<span key="minutes" className="whitespace-nowrap">{task.estimatedMinutes} min</span>)
  }

  const category = visibleCategory(task.category)
  if (category) {
    parts.push(<span key="category">{category}</span>)
  }

  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="sr-only">, </span>}
          {part}
        </Fragment>
      ))}
    </p>
  )
}

export function TasksView({ initialTasks }: TasksViewProps) {
  const guest = useGuestMode()
  const EMPTY_TASKS: GuestTask[] = []
  const localTasks = useSyncExternalStore(subscribe, listTasksLocal, () => EMPTY_TASKS)
  const today = format(new Date(), "yyyy-MM-dd")

  const [isDialogOpen, setIsDialogOpen] = useState(false)
  // The dialog has no DialogTrigger, so remember what opened it and hand focus back on close.
  const openerRef = useRef<HTMLElement | null>(null)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const derivedTasks: DerivedTask[] = useMemo(() => {
    if (guest) {
      return localTasks.map(t => ({
        id: t.id,
        title: t.title,
        description: t.description || "",
        priority: t.priority,
        dueDate: t.dueDate ?? null,
        status: t.status,
        estimatedMinutes: t.estimatedMinutes ?? null,
        category: null,
      }))
    }
    return initialTasks.map(t => ({
      id: t.id,
      title: t.title,
      description: "",
      priority: t.priority === 1 ? "high" : t.priority === 2 ? "med" : "low",
      dueDate: t.due_date ?? null,
      status: t.status === "done" ? "done" : "open",
      estimatedMinutes: null,
      category: t.category ?? null,
    }))
  }, [guest, localTasks, initialTasks])
  const editingTask = derivedTasks.find(t => t.id === editingTaskId) || null

  const [formData, setFormData] = useState({
      title: "",
      description: "",
      priority: "2",
      category: "",
      due_date: undefined as Date | undefined,
      estimated_minutes: ""
  })

  function resetForm() {
      setFormData({ title: "", description: "", priority: "2", category: "", due_date: undefined, estimated_minutes: "" })
      setEditingTaskId(null)
  }

  async function handleSubmit(e: React.FormEvent) {
       e.preventDefault()
       if (guest) {
         if (editingTask) {
           const result = tryGuestMutation(() => updateTaskLocal(editingTask.id, {
             title: formData.title,
             description: formData.description,
             priority: formData.priority === "1" ? "high" : formData.priority === "2" ? "med" : "low",
             dueDate: formData.due_date ? format(formData.due_date, "yyyy-MM-dd") : null,
             estimatedMinutes: formData.estimated_minutes ? Number(formData.estimated_minutes) : null,
           }))
           if (!result.success) return
           toast.success("Task updated")
           setIsDialogOpen(false)
           resetForm()
         } else {
           const result = tryGuestMutation(() => addTaskLocal({
             title: formData.title,
             description: formData.description,
             priority: formData.priority === "1" ? "high" : formData.priority === "2" ? "med" : "low",
             dueDate: formData.due_date ? format(formData.due_date, "yyyy-MM-dd") : null,
             status: "open",
             estimatedMinutes: formData.estimated_minutes ? Number(formData.estimated_minutes) : null,
           }))
           if (!result.success) return
           toast.success("Task created")
           setIsDialogOpen(false)
           resetForm()
         }
         return
       }
       const form = new FormData()
       form.append("title", formData.title)
       form.append("priority", formData.priority)
       if (formData.category) form.append("category", formData.category)
       if (formData.due_date) form.append("due_date", format(formData.due_date, "yyyy-MM-dd"))
       if (formData.estimated_minutes) form.append("estimated_minutes", formData.estimated_minutes)
       if (editingTask) {
         const updates = {
           title: formData.title,
           priority: parseInt(formData.priority),
           category: formData.category,
           due_date: formData.due_date ? format(formData.due_date, "yyyy-MM-dd") : null
         }
         const result = await updateTask(editingTask.id, updates)
         if (result.success) {
           toast.success("Task updated")
           setIsDialogOpen(false)
           resetForm()
         } else {
           toast.error(result.error)
         }
       } else {
         const result = await createTask(form)
         if (result.success) {
           toast.success("Task created")
           setIsDialogOpen(false)
           resetForm()
         } else {
           toast.error(typeof result.error === "string" ? result.error : "Failed to create task")
         }
       }
  }

  async function handleDelete(id: string) {
      if (confirm("Delete this task?")) {
          if (guest) {
            if (!tryGuestMutation(() => deleteTaskLocal(id)).success) return
            toast.success("Task deleted")
          } else {
            const result = await deleteTask(id)
            if (result.success) toast.success("Task deleted")
            else toast.error(result.error)
          }
      }
  }

  async function handleToggle(id: string, status: TaskStatus) {
       if (guest) {
         tryGuestMutation(() => toggleTaskStatusLocal(id))
       } else {
         const result = await toggleTaskStatus(id, status)
         if (!result.success) toast.error(result.error)
       }
  }

  function openEdit(id: string, opener: HTMLElement) {
      const task = derivedTasks.find(t => t.id === id)
      if (!task) return
      openerRef.current = opener
      setEditingTaskId(id)
      setFormData({
        title: task.title,
        description: task.description || "",
        priority: task.priority === "high" ? "1" : task.priority === "med" ? "2" : "3",
        // Keep the task's own category so saving an edit doesn't blank it.
        category: task.category ?? "",
        due_date: task.dueDate ? new Date(task.dueDate) : undefined,
        estimated_minutes: task.estimatedMinutes ? String(task.estimatedMinutes) : "",
      })
      setIsDialogOpen(true)
  }

  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<FilterValue>("all")

  const filteredTasks = derivedTasks.filter(t => {
    const matchesSearch =
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      (t.description || "").toLowerCase().includes(search.toLowerCase())
    if (!matchesSearch) return false
    if (filter === "today") return t.dueDate === today && t.status === "open"
    if (filter === "overdue") return !!t.dueDate && t.dueDate < today && t.status === "open"
    if (filter === "completed") return t.status === "done"
    return true
  })

  const counts: Record<FilterValue, number> = {
    all: derivedTasks.length,
    today: derivedTasks.filter(t => t.status === "open" && t.dueDate === today).length,
    overdue: derivedTasks.filter(t => t.status === "open" && !!t.dueDate && t.dueDate < today).length,
    completed: derivedTasks.filter(t => t.status === "done").length,
  }

  return (
    <div className="animate-fade-in-up">
      {/* Header */}
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[34px] sm:text-[44px]">Tasks</h1>
          <p className="mt-1.5 text-muted-foreground">Manage and track your work.</p>
        </div>
        <Button
          onClick={(e) => { openerRef.current = e.currentTarget; resetForm(); setIsDialogOpen(true); }}
          className="h-11 w-full sm:h-10 sm:w-auto"
        >
          New task
        </Button>
      </header>

      {/* Filters and search */}
      <div className="mt-6 flex flex-col gap-4 sm:mt-8 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div role="group" aria-label="Filter tasks" className="inline-flex w-fit max-w-full flex-wrap items-center rounded-[24px] bg-panel p-1 shadow-[inset_0_0_0_1px_var(--edge)] sm:rounded-full">
          {FILTERS.map(f => {
            const selected = filter === f.value
            const count = counts[f.value]
            return (
              <button
                key={f.value}
                type="button"
                aria-pressed={selected}
                onClick={() => setFilter(f.value)}
                className={cn(
                  "flex min-h-11 items-center rounded-full px-3 text-sm ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  selected ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span>
                  {f.label}
                  {count > 0 && <span className="ml-0.5 tabular-nums"> {count}</span>}
                </span>
              </button>
            )
          })}
        </div>
        <div className="sm:w-56">
          <Label htmlFor="task-search" className="sr-only">Search tasks</Label>
          <Input
            id="task-search"
            placeholder="Search tasks"
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoComplete="off"
            className="h-11"
          />
        </div>
      </div>

      {/* Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent
            onCloseAutoFocus={(e) => { e.preventDefault(); openerRef.current?.focus() }}
            className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-md"
          >
              <DialogHeader className="text-left">
                  <DialogTitle className="pr-9 text-2xl font-medium leading-tight">{editingTask ? "Edit task" : "New task"}</DialogTitle>
                  <DialogDescription className="sr-only">
                    {editingTask ? "Change the details of this task and save." : "Add the details of your task and save."}
                  </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="space-y-2">
                      <Label htmlFor="task-title">Title</Label>
                      <Input
                        id="task-title"
                        value={formData.title}
                        onChange={e => setFormData({...formData, title: e.target.value})}
                        required
                        autoComplete="off"
                        className="h-11 text-base"
                      />
                  </div>
                  <div className="space-y-2">
                      <Label htmlFor="task-description">Description</Label>
                      <Input
                        id="task-description"
                        value={formData.description}
                        onChange={e => setFormData({...formData, description: e.target.value})}
                        autoComplete="off"
                        className="h-11 text-base"
                      />
                  </div>
                  <fieldset>
                      <legend className="mb-1 text-sm font-medium leading-none">Priority</legend>
                      <div className="inline-flex flex-wrap rounded-full bg-muted p-1">
                          {PRIORITY_OPTIONS.map(option => (
                              <label key={option.value} className="flex cursor-pointer items-center">
                                  <input
                                    type="radio"
                                    name="task-priority"
                                    value={option.value}
                                    checked={formData.priority === option.value}
                                    onChange={() => setFormData({...formData, priority: option.value})}
                                    className="peer sr-only"
                                  />
                                  <span className="flex min-h-11 items-center rounded-full px-4 text-sm text-muted-foreground ring-offset-background transition-colors hover:text-foreground peer-checked:bg-foreground peer-checked:text-background peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2">
                                    {option.label}
                                  </span>
                              </label>
                          ))}
                      </div>
                  </fieldset>
                  <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
                      <div className="space-y-2">
                          <Label id="task-due-label">Due date</Label>
                          <Popover>
                              <PopoverTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    aria-labelledby="task-due-label task-due-value"
                                    className={cn(
                                      // Matches the glass fields around it rather than looking like a button
                                      "h-11 w-full justify-start rounded-[14px] bg-muted px-4 text-left text-[15px] font-normal backdrop-blur-none",
                                      !formData.due_date && "text-muted-foreground"
                                    )}
                                  >
                                    <span id="task-due-value">
                                      {formData.due_date ? format(formData.due_date, "PPP") : "Pick a date"}
                                    </span>
                                  </Button>
                              </PopoverTrigger>
                              <PopoverContent
                            className="w-auto p-0 shadow-none"
                            align="start"
                            onOpenAutoFocus={(e) => {
                              // Land on the day grid (selected day, else today) rather than the month arrows.
                              const day = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>("td button:not([tabindex='-1'])")
                              if (day) { e.preventDefault(); day.focus() }
                            }}
                          >
                                  <Calendar
                                    mode="single"
                                    selected={formData.due_date}
                                    onSelect={(d) => setFormData({...formData, due_date: d})}
                                    autoFocus
                                  />
                              </PopoverContent>
                          </Popover>
                      </div>
                      <div className="space-y-2">
                          <Label htmlFor="task-minutes">Estimated minutes</Label>
                          <Input
                            id="task-minutes"
                            type="number"
                            inputMode="numeric"
                            min="0"
                            className="h-11 text-base"
                            value={formData.estimated_minutes}
                            onChange={e => setFormData({...formData, estimated_minutes: e.target.value})}
                          />
                      </div>
                  </div>
                  <div className="space-y-2">
                      <Label htmlFor="task-category">Category</Label>
                      <Input
                         id="task-category"
                         value={formData.category}
                         onChange={e => setFormData({...formData, category: e.target.value})}
                         autoComplete="off"
                        className="h-11 text-base"
                      />
                  </div>
                  <DialogFooter className="flex-col gap-2 pt-1 sm:flex-row-reverse sm:justify-start sm:space-x-0">
                      <Button type="submit" className="h-11 sm:h-10">Save task</Button>
                      <Button
                        type="button"
                        variant="link"
                        onClick={() => setIsDialogOpen(false)}
                        className="h-11 text-base"
                      >
                        Cancel
                      </Button>
                  </DialogFooter>
              </form>
          </DialogContent>
      </Dialog>

      {/* Task List */}
      <div className="panel mt-6 px-6 py-3">
          {filteredTasks.length > 0 && (
            <ul>
              {filteredTasks.map(task => {
                const overdue = !!task.dueDate && task.dueDate < today && task.status === "open"
                const done = task.status === "done"
                const titleId = `task-title-${task.id}`
                return (
                  <li key={task.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 rounded-[14px] -mx-3.5 px-3.5 pb-1.5 pt-3 transition-colors hover:bg-panel sm:pb-3 sm:grid-cols-[1.25rem_minmax(0,1fr)_auto]">
                    <Checkbox
                      checked={done}
                      onCheckedChange={() => handleToggle(task.id, done ? "done" : "todo")}
                      aria-labelledby={titleId}
                      className="relative mt-1.5 h-5 w-5 border-input after:absolute after:-inset-[13px] after:content-[''] data-[state=checked]:border-primary"
                    />
                    <div className="min-w-0 py-1.5">
                      <p
                        id={titleId}
                        className={cn(
                          "text-base leading-snug [overflow-wrap:anywhere]",
                          done && "text-muted-foreground line-through"
                        )}
                      >
                        {task.title}
                      </p>
                      <TaskMeta task={task} overdue={overdue} />
                    </div>
                    <div className="col-start-2 -ml-2.5 -mt-1 flex items-center sm:col-start-3 sm:row-start-1 sm:ml-0 sm:mt-0 sm:self-center">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={(e) => openEdit(task.id, e.currentTarget)}
                        aria-label={`Edit ${task.title}`}
                        className="h-11 px-2.5 font-normal text-muted-foreground hover:text-foreground"
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => handleDelete(task.id)}
                        aria-label={`Delete ${task.title}`}
                        className="h-11 px-2.5 font-normal text-muted-foreground hover:text-destructive"
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          <div role="status" aria-live="polite">
            {filteredTasks.length === 0 && (
              <p className="py-12 text-muted-foreground">
                {derivedTasks.length === 0
                  ? "No tasks yet. Add one whenever you're ready."
                  : "No tasks match this view."}
              </p>
            )}
          </div>
      </div>
    </div>
  )
}
