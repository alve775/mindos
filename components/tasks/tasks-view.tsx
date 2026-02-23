"use client"

import { useState } from "react"
import { createTask, deleteTask, updateTask, toggleTaskStatus } from "@/app/actions/task"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent } from "@/components/ui/card"
import { toast } from "sonner"
import { Trash2, Edit2, Plus, Calendar as CalendarIcon } from "lucide-react"
import { format } from "date-fns"
import { cn } from "@/lib/utils"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"

interface TasksViewProps {
  initialTasks: any[]
}

export function TasksView({ initialTasks }: TasksViewProps) {
  // We rely on Props for initial data, but since we use server actions with revalidatePath,
  // the page might not re-render deeply unless we use router.refresh() or specialized hooks.
  // For simplicity, we just use the props which Next.js should update on revalidate.
  
  const [tasks, setTasks] = useState(initialTasks)
  // Sync state with props when props change (basic hydration of server data)
  // Actually, better to just use props directly if we trust revalidatePath works.
  // But let's use state for optimistic UI updates if needed, though for MVP we might skip optimistic.
  // Let's rely on props.
  const displayTasks = initialTasks;

  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<any>(null)
  
  const [formData, setFormData] = useState({
      title: "",
      priority: "2",
      category: "",
      due_date: undefined as Date | undefined
  })

  function resetForm() {
      setFormData({ title: "", priority: "2", category: "", due_date: undefined })
      setEditingTask(null)
  }

  async function handleSubmit(e: React.FormEvent) {
       e.preventDefault()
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
               // toast.error(result.error) // error format might be object
               toast.error("Failed to create task")
           }
       }
  }

  async function handleDelete(id: string) {
      if (confirm("Delete this task?")) {
          const result = await deleteTask(id)
          if (result.success) toast.success("Task deleted")
          else toast.error(result.error)
      }
  }

  async function handleToggle(id: string, status: string) {
       const result = await toggleTaskStatus(id, status)
       if (!result.success) toast.error(result.error)
  }
  
  function openEdit(task: any) {
      setEditingTask(task)
      setFormData({
          title: task.title,
          priority: String(task.priority),
          category: task.category || "",
          due_date: task.due_date ? new Date(task.due_date) : undefined
      })
      setIsDialogOpen(true)
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Tasks</h1>
        <Button onClick={() => { resetForm(); setIsDialogOpen(true); }}>
            <Plus className="mr-2 h-4 w-4" /> New Task
        </Button>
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
          {displayTasks.map(task => (
              <Card key={task.id} className="p-4 flex items-center gap-4">
                  <Checkbox 
                     checked={task.status === 'done'} 
                     onCheckedChange={() => handleToggle(task.id, task.status)}
                  />
                  <div className="flex-1">
                      <p className={cn("font-medium", task.status === 'done' && "line-through text-muted-foreground")}>
                          {task.title}
                      </p>
                      <div className="flex gap-2 text-xs text-muted-foreground mt-1">
                          {task.priority === 1 && <Badge variant="destructive" className="h-5 px-1">High</Badge>}
                          {task.priority === 2 && <Badge variant="secondary" className="h-5 px-1">Med</Badge>}
                          {task.priority === 3 && <Badge variant="outline" className="h-5 px-1">Low</Badge>}
                          
                          {task.due_date && (
                              <span className="flex items-center">
                                  <CalendarIcon className="mr-1 h-3 w-3" />
                                  {format(new Date(task.due_date), "MMM d")}
                              </span>
                          )}
                          {task.category && <span>• {task.category}</span>}
                      </div>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(task)}>
                      <Edit2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(task.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
              </Card>
          ))}
          {displayTasks.length === 0 && <div className="text-center text-muted-foreground py-10">No tasks found.</div>}
      </div>
    </div>
  )
}
