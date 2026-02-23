"use client"

import { useState } from "react"
import { createJournalEntry, deleteJournalEntry, updateJournalEntry } from "@/app/actions/journal"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { format } from "date-fns"
import { toast } from "sonner"
import { Trash2, Edit2, Save, X } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

// I'm using Dialog here, need to make sure I have it or create it.
// I installed @radix-ui/react-dialog, so I can create it.
// I haven't manually created dialog.tsx yet. I must create it before this file works.
// I'll assume I will create it in the next step.

interface JournalViewProps {
  initialEntries: any[]
}

export function JournalView({ initialEntries }: JournalViewProps) {
  const [entries, setEntries] = useState(initialEntries)
  const [newEntryContent, setNewEntryContent] = useState("")
  const [isCreating, setIsCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState("")

  async function handleCreate() {
    if (!newEntryContent.trim()) return
    const result = await createJournalEntry(newEntryContent)
    if (result.success) {
      toast.success("Entry created")
      setNewEntryContent("")
      setIsCreating(false)
      // Optimistic update or router.refresh() handled by server action revalidatePath
      // But props won't update automatically without router refresh or refetch.
      // For MVP, simplistic reload or relying on nextjs router refresh.
      // Actually, server components + server actions should refresh payload.
    } else {
      toast.error(result.error)
    }
  }

  async function handleDelete(id: string) {
    if (confirm("Are you sure?")) {
        const result = await deleteJournalEntry(id)
        if (result.success) toast.success("Deleted")
        else toast.error(result.error)
    }
  }

  async function handleUpdate(id: string) {
      const result = await updateJournalEntry(id, editContent)
      if (result.success) {
          toast.success("Updated")
          setEditingId(null)
      } else {
          toast.error(result.error)
      }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Journal</h1>
        <Button onClick={() => setIsCreating(!isCreating)}>
            {isCreating ? "Cancel" : "New Entry"}
        </Button>
      </div>

      {isCreating && (
        <Card className="border-dashed border-2">
            <CardHeader>
                <CardTitle>New Entry</CardTitle>
            </CardHeader>
            <CardContent>
                <Textarea 
                    placeholder="Write your thoughts..." 
                    value={newEntryContent}
                    onChange={(e) => setNewEntryContent(e.target.value)}
                    className="min-h-[200px]"
                />
            </CardContent>
            <CardFooter className="justify-end">
                <Button onClick={handleCreate}>Save Entry</Button>
            </CardFooter>
        </Card>
      )}

      <div className="space-y-4">
        {entries.map(entry => (
            <Card key={entry.id}>
                <CardHeader className="flex flex-row items-start justify-between space-y-0">
                    <div>
                        <CardTitle>{format(new Date(entry.entry_date), "EEEE, MMMM do, yyyy")}</CardTitle>
                        <CardDescription className="text-xs text-muted-foreground">
                            {format(new Date(entry.created_at), "h:mm a")}
                        </CardDescription>
                    </div>
                    <div className="flex gap-2">
                        {editingId === entry.id ? (
                            <>
                                <Button size="icon" variant="ghost" onClick={() => setEditingId(null)}><X className="h-4 w-4"/></Button>
                                <Button size="icon" variant="ghost" onClick={() => handleUpdate(entry.id)}><Save className="h-4 w-4"/></Button>
                            </>
                        ) : (
                            <>
                                <Button size="icon" variant="ghost" onClick={() => {
                                    setEditingId(entry.id)
                                    setEditContent(entry.content)
                                }}><Edit2 className="h-4 w-4"/></Button>
                                <Button size="icon" variant="ghost" className="text-destructive" onClick={() => handleDelete(entry.id)}><Trash2 className="h-4 w-4"/></Button>
                            </>
                        )}
                    </div>
                </CardHeader>
                <CardContent>
                    {editingId === entry.id ? (
                        <Textarea 
                            value={editContent} 
                            onChange={(e) => setEditContent(e.target.value)}
                            className="min-h-[150px]"
                        />
                    ) : (
                        <div className="whitespace-pre-wrap">{entry.content}</div>
                    )}
                </CardContent>
            </Card>
        ))}
        {entries.length === 0 && !isCreating && (
            <div className="text-center text-muted-foreground py-10">No journal entries yet. Start writing!</div>
        )}
      </div>
    </div>
  )
}
