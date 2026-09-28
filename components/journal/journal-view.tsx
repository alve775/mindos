"use client"

import { useMemo, useState, useSyncExternalStore, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { format } from "date-fns"
import { toast } from "sonner"
import { addJournalEntry, deleteJournalEntryLocal, listJournal, subscribe, updateJournalEntryLocal } from "@/lib/dataStore"
import { createJournalEntry, deleteJournalEntry, updateJournalEntry } from "@/app/actions/journal"
import type { JournalEntry as GuestJournal } from "@/lib/dataStore"
import { cn } from "@/lib/utils"
import { BookOpen, Flame, Pencil, Plus, Trash2, Save, Heart } from "lucide-react"

interface JournalViewProps {
  initialEntries: Array<{
    id: string
    entry_date: string
    created_at: string
    title: string | null
    content: string
    tags: string[] | null
    mood: number | null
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
        title: e.title ?? "",
        body: e.content,
        tags: e.tags ?? [],
        mood: e.mood ?? undefined,
      }))

  const [selectedId, setSelectedId] = useState<string | null>(autoNew ? null : null)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [tags, setTags] = useState("")
  const [mood, setMood] = useState("")
  const [saving, startSaving] = useTransition()

  const sorted = useMemo(() => {
    return [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [entries])

  const stats = useMemo(() => {
    const today = new Date()
    const dayKeys = new Set(sorted.map(e => format(new Date(e.createdAt), "yyyy-MM-dd")))
    let streak = 0
    for (let i = 0; i < 365; i++) {
      const d = new Date(today)
      d.setDate(d.getDate() - i)
      const key = format(d, "yyyy-MM-dd")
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
    if (!body.trim() || saving) return
    const tagsArr = tags.split(",").map(t => t.trim()).filter(Boolean)
    const moodVal = mood ? Math.round(Math.max(1, Math.min(10, Number(mood)))) : undefined

    if (guest) {
      if (selectedId) {
        updateJournalEntryLocal(selectedId, { title, body, tags: tagsArr, mood: moodVal })
        toast.success("Entry updated")
      } else {
        const created = addJournalEntry({ title, body, tags: tagsArr, mood: moodVal })
        setSelectedId(created.id)
        toast.success("Entry saved")
      }
      return
    }

    // Signed in: persist to Supabase; revalidatePath in the action refreshes initialEntries
    const input = { title, content: body, tags: tagsArr, mood: moodVal }
    startSaving(async () => {
      if (selectedId) {
        const res = await updateJournalEntry(selectedId, input)
        if (res.error) toast.error(res.error)
        else toast.success("Entry updated")
      } else {
        const res = await createJournalEntry(input)
        if (res.error) {
          toast.error(res.error)
        } else {
          if (res.id) setSelectedId(res.id)
          toast.success("Entry saved")
        }
      }
    })
  }

  function handleDelete() {
    if (!selectedId || saving) return
    if (!confirm("Delete this entry?")) return

    if (guest) {
      deleteJournalEntryLocal(selectedId)
      clearEditor()
      toast.success("Entry deleted")
      return
    }

    const id = selectedId
    startSaving(async () => {
      const res = await deleteJournalEntry(id)
      if (res.error) {
        toast.error(res.error)
      } else {
        clearEditor()
        toast.success("Entry deleted")
      }
    })
  }

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Journal</h1>
          <p className="text-muted-foreground mt-1">Reflect on your thoughts and feelings.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={clearEditor} className="rounded-xl">
            <Plus className="mr-2 h-4 w-4" />
            New Entry
          </Button>
          <Button onClick={handleSave} disabled={saving} className="rounded-xl bg-gradient-to-r from-primary to-[oklch(0.6_0.2_320)] hover:opacity-90">
            <Save className="mr-2 h-4 w-4" />
            Save
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="glass card-hover">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">This Week</p>
                <p className="text-3xl font-bold mt-1">{stats.weekCount}</p>
              </div>
              <div className="p-3 rounded-xl bg-primary/10">
                <BookOpen className="w-5 h-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="glass card-hover">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Streak</p>
                <p className="text-3xl font-bold mt-1">
                  {stats.streak}
                  <span className="text-base font-normal text-muted-foreground ml-1">days</span>
                </p>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10">
                <Flame className="w-5 h-5 text-amber-500" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Entry List */}
        <div className="lg:col-span-1 space-y-2">
          {sorted.length === 0 && (
            <Card className="glass">
              <CardContent className="py-10 text-center">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
                  <Pencil className="w-6 h-6 text-primary" />
                </div>
                <p className="text-sm font-medium text-muted-foreground">No journal entries yet.</p>
                <p className="text-xs text-muted-foreground/70 mt-1">Write your first one above.</p>
              </CardContent>
            </Card>
          )}
          {sorted.map(entry => (
            <Card
              key={entry.id}
              className={cn(
                "cursor-pointer glass card-hover transition-all duration-200",
                selectedId === entry.id && "ring-2 ring-primary/50 border-primary/30"
              )}
              onClick={() => loadEntry(entry.id)}
            >
              <CardContent className="py-4 px-4">
                <p className="font-medium text-sm truncate">
                  {entry.title || "Untitled"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {format(new Date(entry.createdAt), "MMM d, yyyy")}
                </p>
                <p className="text-xs text-muted-foreground/70 mt-2 line-clamp-2">
                  {entry.body.slice(0, 80)}{entry.body.length > 80 ? "…" : ""}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Editor */}
        <div className="lg:col-span-2">
          <Card className="glass">
            <CardHeader>
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Pencil className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <CardTitle>{selectedId ? "Editing Entry" : "New Entry"}</CardTitle>
                  <CardDescription>Let your thoughts flow freely.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                placeholder="Title (optional)"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="rounded-xl text-base font-medium border-0 bg-muted/30 focus:bg-muted/50 transition-colors"
              />
              <Textarea
                placeholder="Write your thoughts..."
                value={body}
                onChange={e => setBody(e.target.value)}
                className="min-h-[240px] rounded-xl border-0 bg-muted/30 focus:bg-muted/50 transition-colors resize-none text-sm leading-relaxed"
              />
              <div className="grid gap-4 md:grid-cols-2">
                <Input
                  placeholder="Tags (comma-separated)"
                  value={tags}
                  onChange={e => setTags(e.target.value)}
                  className="rounded-xl border-0 bg-muted/30"
                />
                <div className="relative">
                  <Heart className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="number"
                    min="1"
                    max="10"
                    placeholder="Mood (1-10)"
                    value={mood}
                    onChange={e => setMood(e.target.value)}
                    className="rounded-xl border-0 bg-muted/30 pl-9"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button onClick={handleSave} disabled={saving} className="rounded-xl bg-gradient-to-r from-primary to-[oklch(0.6_0.2_320)] hover:opacity-90">
                  <Save className="mr-2 h-4 w-4" />
                  Save
                </Button>
                <Button variant="outline" onClick={clearEditor} className="rounded-xl">
                  <Plus className="mr-2 h-4 w-4" />
                  New
                </Button>
                <Button variant="ghost" onClick={handleDelete} disabled={!selectedId || saving} className="rounded-xl text-destructive hover:text-destructive">
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </Button>
                {mood && <Badge variant="secondary" className="ml-auto self-center">Mood {mood}</Badge>}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
