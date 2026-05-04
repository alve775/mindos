"use client"

import { useMemo, useState, useSyncExternalStore } from "react"
import { createTask, deleteTask, updateTask, toggleTaskStatus } from "@/app/actions/task"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent } from "@/components/ui/card"
import { toast } from "sonner"
import { Trash2, Edit2, Plus, Calendar as CalendarIcon, CheckCircle2, Circle, ListTodo, AlertTriangle, Search } from "lucide-react"
import { format } from "date-fns"
import { cn } from "@/lib/utils"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { addTask as addTaskLocal, deleteTaskLocal, listTasks as listTasksLocal, subscribe, toggleTaskStatusLocal, updateTaskLocal } from "@/lib/dataStore"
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

const priorityConfig = {
  high: { label: "High", color: "text-red-500", bg: "bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400" },
  med: { label: "Med", color: "text-amber-500", bg: "bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400" },
  low: { label: "Low", color: "text-emerald-500", bg: "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400" },
}

export function TasksView({ initialTasks }: TasksViewProps) {
  const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  const EMPTY_TASKS: GuestTask[] = []
  const localTasks = useSyncExternalStore(subscribe, listTasksLocal, () => EMPTY_TASKS)
  const today = new Date().toISOString().slice(0, 10)

  const [isDialogOpen, setIsDialogOpen] = useState(false)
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
           updateTaskLocal(editingTask.id, {
             title: formData.title,
             description: formData.description,
             priority: formData.priority === "1" ? "high" : formData.priority === "2" ? "med" : "low",
             dueDate: formData.due_date ? format(formData.due_date, "yyyy-MM-dd") : null,
             estimatedMinutes: formData.estimated_minutes ? Number(formData.estimated_minutes) : null,
           })
           toast.success("Task updated")
           setIsDialogOpen(false)
           resetForm()
         } else {
           addTaskLocal({
             title: formData.title,
             description: formData.description,
             priority: formData.priority === "1" ? "high" : formData.priority === "2" ? "med" : "low",
             dueDate: formData.due_date ? format(formData.due_date, "yyyy-MM-dd") : null,
             status: "open",
             estimatedMinutes: formData.estimated_minutes ? Number(formData.estimated_minutes) : null,
           })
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
           toast.error("Failed to create task")
         }
       }
  }

  async function handleDelete(id: string) {
      if (confirm("Delete this task?")) {
          if (guest) {
            deleteTaskLocal(id)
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
         toggleTaskStatusLocal(id)
       } else {
         const result = await toggleTaskStatus(id, status)
         if (!result.success) toast.error(result.error)
       }
  }
  
  function openEdit(id: string) {
      const task = derivedTasks.find(t => t.id === id)
      if (!task) return
      setEditingTaskId(id)
      setFormData({
        title: task.title,
        description: task.description || "",
        priority: task.priority === "high" ? "1" : task.priority === "med" ? "2" : "3",
        category: "",
        due_date: task.dueDate ? new Date(task.dueDate) : undefined,
        estimated_minutes: task.estimatedMinutes ? String(task.estimatedMinutes) : "",
      })
      setIsDialogOpen(true)
  }

  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState("all")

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

  const counts = {
    open: derivedTasks.filter(t => t.status === "open").length,
    today: derivedTasks.filter(t => t.status === "open" && t.dueDate === today).length,
    completed: derivedTasks.filter(t => t.status === "done").length,
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Tasks</h1>
          <p className="text-muted-foreground mt-1">Manage and track your work.</p>
        </div>
        <Button
          onClick={() => { resetForm(); setIsDialogOpen(true); }}
          className="rounded-xl bg-gradient-to-r from-primary to-[oklch(0.6_0.2_320)] hover:opacity-90"
        >
          <Plus className="mr-2 h-4 w-4" /> New Task
        </Button>
      </div>

      {/* Stats Bar */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="glass card-hover cursor-pointer" onClick={() => setFilter("all")}>
          <CardContent className="pt-5 pb-4 text-center">
            <p className="text-2xl font-bold">{counts.open}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Open</p>
          </CardContent>
        </Card>
        <Card className="glass card-hover cursor-pointer" onClick={() => setFilter("today")}>
          <CardContent className="pt-5 pb-4 text-center">
            <p className="text-2xl font-bold text-primary">{counts.today}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Due Today</p>
          </CardContent>
        </Card>
        <Card className="glass card-hover cursor-pointer" onClick={() => setFilter("completed")}>
          <CardContent className="pt-5 pb-4 text-center">
            <p className="text-2xl font-bold text-emerald-500">{counts.completed}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Completed</p>
          </CardContent>
        </Card>
      </div>

      {/* Search & Filter */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search tasks..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9 rounded-xl border-0 bg-muted/40 focus:bg-muted/60"
          />
        </div>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-[140px] rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="rounded-2xl">
              <DialogHeader>
                  <DialogTitle>{editingTask ? "Edit Task" : "New Task"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                      <Label>Title</Label>
                      <Input 
                        value={formData.title} 
                        onChange={e => setFormData({...formData, title: e.target.value})}
                        required
                        className="rounded-xl"
                      />
                  </div>
                  <div className="space-y-2">
                      <Label>Description</Label>
                      <Input 
                        value={formData.description} 
                        onChange={e => setFormData({...formData, description: e.target.value})}
                        className="rounded-xl"
                      />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                          <Label>Priority</Label>
                          <Select 
                            value={formData.priority} 
                            onValueChange={v => setFormData({...formData, priority: v})}
                           >
                              <SelectTrigger className="rounded-xl">
                                  <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                  <SelectItem value="1">High</SelectItem>
                                  <SelectItem value="2">Medium</SelectItem>
                                  <SelectItem value="3">Low</SelectItem>
                              </SelectContent>
                          </Select>
                      </div>
                      <div className="space-y-2">
                          <Label>Category</Label>
                          <Input 
                             value={formData.category} 
                             onChange={e => setFormData({...formData, category: e.target.value})}
                             className="rounded-xl"
                          />
                      </div>
                  </div>
                  <div className="space-y-2">
                      <Label>Estimated Minutes</Label>
                      <Input
                        type="number"
                        min="0"
                        value={formData.estimated_minutes}
                        onChange={e => setFormData({...formData, estimated_minutes: e.target.value})}
                        className="rounded-xl"
                      />
                  </div>
                  <div className="space-y-2">
                      <Label>Due Date</Label>
                      <Popover>
                          <PopoverTrigger asChild>
                              <Button
                                variant={"outline"}
                                className={cn(
                                  "w-full justify-start text-left font-normal rounded-xl",
                                  !formData.due_date && "text-muted-foreground"
                                )}
                              >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {formData.due_date ? format(formData.due_date, "PPP") : <span>Pick a date</span>}
                              </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                              <Calendar
                                mode="single"
                                selected={formData.due_date}
                                onSelect={(d) => setFormData({...formData, due_date: d})}
                                initialFocus
                              />
                          </PopoverContent>
                      </Popover>
                  </div>
                  <DialogFooter>
                      <Button type="submit" className="rounded-xl">{editingTask ? "Update" : "Create"}</Button>
                  </DialogFooter>
              </form>
          </DialogContent>
      </Dialog>

      {/* Task List */}
      <div className="space-y-2">
          {filteredTasks.map(task => {
              const overdue = !!task.dueDate && task.dueDate < today && task.status === "open"
              const pri = priorityConfig[task.priority]
              return (
              <Card key={task.id} className={cn(
                "glass card-hover",
                overdue && "border-red-500/20"
              )}>
                <CardContent className="py-3 px-4 flex items-center gap-3">
                  <button
                    onClick={() => handleToggle(task.id, task.status === "done" ? "done" : "todo")}
                    className="flex-shrink-0 transition-transform hover:scale-110"
                  >
                    {task.status === "done" ? (
                      <CheckCircle2 className="h-5 w-5 text-primary" />
                    ) : (
                      <Circle className="h-5 w-5 text-muted-foreground/40 hover:text-primary/60 transition-colors" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={cn("font-medium text-sm", task.status === "done" && "line-through text-muted-foreground")}>
                      {task.title}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="outline" className={cn("text-[10px] h-5 px-1.5 border", pri.bg)}>
                        {pri.label}
                      </Badge>
                      {task.dueDate && (
                        <span className="flex items-center text-xs text-muted-foreground">
                          <CalendarIcon className="mr-1 h-3 w-3" />
                          {format(new Date(task.dueDate), "MMM d")}
                        </span>
                      )}
                      {overdue && (
                        <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
                          <AlertTriangle className="mr-0.5 h-3 w-3" />
                          Overdue
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(task.id)} className="rounded-xl h-8 w-8">
                    <Edit2 className="h-3.5 w-3.5 text-muted-foreground" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(task.id)} className="rounded-xl h-8 w-8">
                    <Trash2 className="h-3.5 w-3.5 text-destructive/70 hover:text-destructive" />
                  </Button>
                </CardContent>
              </Card>
          )})}
          {filteredTasks.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16">
              <div className="w-14 h-14 rounded-2xl bg-muted/50 flex items-center justify-center mb-3">
                <ListTodo className="w-7 h-7 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-muted-foreground">No tasks found.</p>
              <p className="text-xs text-muted-foreground/70 mt-1">Create one to get started!</p>
            </div>
          )}
      </div>
    </div>
  )
}
