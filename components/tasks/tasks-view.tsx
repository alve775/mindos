"use client"

import { useMemo, useState, useSyncExternalStore } from "react"
import { createTask, deleteTask, updateTask, toggleTaskStatus } from "@/app/actions/task"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card } from "@/components/ui/card"
import { toast } from "sonner"
import { Trash2, Edit2, Plus, Calendar as CalendarIcon } from "lucide-react"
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

export function TasksView({ initialTasks }: TasksViewProps) {
  // We rely on Props for initial data, but since we use server actions with revalidatePath,
  // the page might not re-render deeply unless we use router.refresh() or specialized hooks.
  // For simplicity, we just use the props which Next.js should update on revalidate.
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
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="text-3xl font-bold">Tasks</h1>
        <div className="flex gap-2">
          <Input
            placeholder="Search tasks"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full md:w-64"
          />
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="overdue">Overdue</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={() => { resetForm(); setIsDialogOpen(true); }}>
            <Plus className="mr-2 h-4 w-4" /> New Task
          </Button>
        </div>
      </div>

      <div className="flex gap-3 text-sm text-muted-foreground">
        <span>Open: {counts.open}</span>
        <span>Due today: {counts.today}</span>
        <span>Completed: {counts.completed}</span>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent>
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
                      />
                  </div>
                  <div className="space-y-2">
                      <Label>Description</Label>
                      <Input 
                        value={formData.description} 
                        onChange={e => setFormData({...formData, description: e.target.value})}
                      />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                          <Label>Priority</Label>
                          <Select 
                            value={formData.priority} 
                            onValueChange={v => setFormData({...formData, priority: v})}
                           >
                              <SelectTrigger>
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
                      />
                  </div>
                  <div className="space-y-2">
                      <Label>Due Date</Label>
                      <Popover>
                          <PopoverTrigger asChild>
                              <Button
                                variant={"outline"}
                                className={cn(
                                  "w-full justify-start text-left font-normal",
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
                      <Button type="submit">{editingTask ? "Update" : "Create"}</Button>
                  </DialogFooter>
              </form>
          </DialogContent>
      </Dialog>

      <div className="space-y-2">
          {filteredTasks.map(task => {
              const overdue = !!task.dueDate && task.dueDate < today && task.status === "open"
              return (
              <Card key={task.id} className="p-4 flex items-center gap-4">
                  <Checkbox 
                     checked={task.status === "done"} 
                     onCheckedChange={() => handleToggle(task.id, task.status === "done" ? "done" : "todo")}
                  />
                  <div className="flex-1">
                      <p className={cn("font-medium", task.status === "done" && "line-through text-muted-foreground")}>
                          {task.title}
                      </p>
                      <div className="flex gap-2 text-xs text-muted-foreground mt-1">
                          {task.priority === "high" && <Badge variant="destructive" className="h-5 px-1">High</Badge>}
                          {task.priority === "med" && <Badge variant="secondary" className="h-5 px-1">Med</Badge>}
                          {task.priority === "low" && <Badge variant="outline" className="h-5 px-1">Low</Badge>}
                          
                          {task.dueDate && (
                              <span className="flex items-center">
                                  <CalendarIcon className="mr-1 h-3 w-3" />
                                  {format(new Date(task.dueDate), "MMM d")}
                              </span>
                          )}
                          {overdue && <Badge variant="destructive" className="h-5 px-1">Overdue</Badge>}
                      </div>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(task.id)}>
                      <Edit2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(task.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
              </Card>
          )})}
          {filteredTasks.length === 0 && <div className="text-center text-muted-foreground py-10">No tasks found.</div>}
      </div>
    </div>
  )
}
