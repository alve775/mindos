"use client"

import { useMemo, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { format } from "date-fns"
import { toast } from "sonner"
import { addJournalEntry, deleteJournalEntryLocal, listJournal, subscribe, updateJournalEntryLocal } from "@/lib/dataStore"
import type { JournalEntry as GuestJournal } from "@/lib/dataStore"
import { cn } from "@/lib/utils"

interface JournalViewProps {
  initialEntries: Array<{
    id: string
    entry_date: string
    created_at: string
    content: string
  }>
  autoNew?: boolean
}

export function JournalView({ initialEntries, autoNew }: JournalViewProps) {
  const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  const EMPTY: GuestJournal[] = []
  const guestEntries = useSyncExternalStore(subscribe, listJournal, () => EMPTY)
  const entries = guest
    ? guestEntries
    : initialEntries.map(e => ({
        id: e.id,
        createdAt: e.created_at,
        title: "",
        body: e.content,
        tags: [],
        mood: undefined,
      }))

  const [selectedId, setSelectedId] = useState<string | null>(autoNew ? null : null)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [tags, setTags] = useState("")
  const [mood, setMood] = useState("")

  const sorted = useMemo(() => {
    return [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [entries])

  const stats = useMemo(() => {
    const today = new Date()
    const dayKeys = new Set(sorted.map(e => e.createdAt.slice(0, 10)))
    let streak = 0
    for (let i = 0; i < 365; i++) {
      const d = new Date(today)
      d.setDate(d.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      if (!dayKeys.has(key)) break
      streak += 1
    }
    const weekStart = new Date(today)
    weekStart.setDate(today.getDate() - 6)
    const weekCount = sorted.filter(e => new Date(e.createdAt) >= weekStart).length
    return { streak, weekCount }
  }, [sorted])

  function loadEntry(id: string) {
    const entry = sorted.find(e => e.id === id)
    if (!entry) return
    setSelectedId(id)
    setTitle(entry.title || "")
    setBody(entry.body || "")
    setTags((entry.tags || []).join(", "))
    setMood(entry.mood ? String(entry.mood) : "")
  }

  function clearEditor() {
    setSelectedId(null)
    setTitle("")
    setBody("")
    setTags("")
    setMood("")
  }

  function handleSave() {
    if (!body.trim()) return
    const tagsArr = tags.split(",").map(t => t.trim()).filter(Boolean)
    const moodVal = mood ? Math.max(1, Math.min(10, Number(mood))) : undefined
    if (selectedId) {
      updateJournalEntryLocal(selectedId, { title, body, tags: tagsArr, mood: moodVal })
      toast.success("Entry updated")
    } else {
      const created = addJournalEntry({ title, body, tags: tagsArr, mood: moodVal })
      setSelectedId(created.id)
      toast.success("Entry saved")
    }
  }

  function handleDelete() {
    if (!selectedId) return
    if (confirm("Delete this entry?")) {
      deleteJournalEntryLocal(selectedId)
      clearEditor()
      toast.success("Entry deleted")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="text-3xl font-bold">Journal</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={clearEditor}>New Entry</Button>
          <Button onClick={handleSave}>Save Entry</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Entries this week</CardTitle>
            <CardDescription>{stats.weekCount}</CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Streak (days)</CardTitle>
            <CardDescription>{stats.streak}</CardDescription>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1 space-y-3">
          {sorted.length === 0 && (
            <Card>
              <CardContent className="py-10 text-center text-muted-foreground">
                No journal entries yet. Write your first one.
              </CardContent>
            </Card>
          )}
          {sorted.map(entry => (
            <Card
              key={entry.id}
              className={cn("cursor-pointer", selectedId === entry.id && "border-primary")}
              onClick={() => loadEntry(entry.id)}
            >
              <CardHeader>
                <CardTitle className="text-base">
                  {entry.title || "Untitled"}
                </CardTitle>
                <CardDescription>
                  {format(new Date(entry.createdAt), "MMM d, yyyy")}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {entry.body.slice(0, 80)}{entry.body.length > 80 ? "…" : ""}
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Editor</CardTitle>
              <CardDescription>
                {selectedId ? "Editing entry" : "New entry"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Input placeholder="Title (optional)" value={title} onChange={e => setTitle(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Textarea
                  placeholder="Write your thoughts..."
                  value={body}
                  onChange={e => setBody(e.target.value)}
                  className="min-h-[200px]"
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Input placeholder="Tags (comma-separated)" value={tags} onChange={e => setTags(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Input type="number" min="1" max="10" placeholder="Mood (1-10)" value={mood} onChange={e => setMood(e.target.value)} />
                </div>
              </div>
              <div className="flex gap-2">
                <Button onClick={handleSave}>Save Entry</Button>
                <Button variant="outline" onClick={clearEditor}>New Entry</Button>
                <Button variant="destructive" onClick={handleDelete} disabled={!selectedId}>Delete</Button>
                {mood && <Badge variant="secondary">Mood {mood}</Badge>}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
