"use client"

import { useGuestMode } from "@/components/guest-mode-provider"
import { useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { ScalePicker } from "@/components/ui/scale-picker"
import { Label } from "@/components/ui/label"
import { format } from "date-fns"
import { toast } from "sonner"
import { addJournalEntry, deleteJournalEntryLocal, listJournal, subscribe, updateJournalEntryLocal } from "@/lib/dataStore"
import { tryGuestMutation } from "@/lib/guest-storage-feedback"
import { createJournalEntry, deleteJournalEntry, updateJournalEntry } from "@/app/actions/journal"
import type { JournalEntry as GuestJournal } from "@/lib/dataStore"
import { cn } from "@/lib/utils"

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

const EMPTY_ENTRIES: GuestJournal[] = []
let lastGuestSnapshot: GuestJournal[] = EMPTY_ENTRIES

// lib/dataStore adds and edits entries in its cached array in place, so that array's identity never
// changes and useSyncExternalStore would not re-render after a save. Hand React a copy that is replaced
// whenever the contents differ (different length, or any entry swapped for a new object).
function getGuestJournalSnapshot(): GuestJournal[] {
  const current = listJournal()
  const same =
    current.length === lastGuestSnapshot.length &&
    current.every((entry, i) => entry === lastGuestSnapshot[i])
  if (!same) lastGuestSnapshot = [...current]
  return lastGuestSnapshot
}

export function JournalView({ initialEntries, autoNew }: JournalViewProps) {
  const guest = useGuestMode()
  const guestEntries = useSyncExternalStore(subscribe, getGuestJournalSnapshot, () => EMPTY_ENTRIES)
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
  const editorRef = useRef<HTMLElement | null>(null)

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

  // One quiet line: how much was written this week, and the streak when there is one.
  const summary = useMemo(() => {
    const week =
      stats.weekCount === 0
        ? "No entries this week"
        : `${stats.weekCount} ${stats.weekCount === 1 ? "entry" : "entries"} this week`
    return stats.streak > 0 ? `${week}, ${stats.streak}-day streak` : week
  }, [stats])

  function loadEntry(id: string) {
    const entry = sorted.find(e => e.id === id)
    if (!entry) return
    setSelectedId(id)
    setTitle(entry.title || "")
    setBody(entry.body || "")
    setTags((entry.tags || []).join(", "))
    setMood(entry.mood ? String(entry.mood) : "")
    // On phones the editor sits below the list; bring it into view.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      editorRef.current?.scrollIntoView({ block: "start" })
    }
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
        if (!tryGuestMutation(() => updateJournalEntryLocal(selectedId, { title, body, tags: tagsArr, mood: moodVal })).success) return
        toast.success("Entry updated")
      } else {
        const result = tryGuestMutation(() => addJournalEntry({ title, body, tags: tagsArr, mood: moodVal }))
        if (!result.success) return
        const created = result.value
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
      if (!tryGuestMutation(() => deleteJournalEntryLocal(selectedId)).success) return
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
    <div className="animate-fade-in-up">
      <header>
        <h1 className="text-[34px] sm:text-[44px]">Journal</h1>
        <p className="mt-2 text-muted-foreground">
          {sorted.length > 0 ? summary : "Reflect on your thoughts and feelings."}
        </p>
      </header>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        {/* Entries */}
        <section aria-labelledby="journal-entries-heading" className="panel px-5 py-4">
          <h2 id="journal-entries-heading" className="section-label font-sans">
            Entries
          </h2>
          {sorted.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No entries yet. A line or two is enough to begin.
            </p>
          ) : (
            <ul className="mt-3 max-h-72 overflow-y-auto lg:max-h-[70vh]">
              {sorted.map(entry => {
                const selected = selectedId === entry.id
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => loadEntry(entry.id)}
                      aria-current={selected ? "true" : undefined}
                      className={cn(
                        "block min-h-11 w-full rounded-[14px] px-3 py-3 text-left transition-colors hover:bg-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        selected && "bg-panel-raised"
                      )}
                    >
                      <span className={cn("block truncate text-sm text-foreground", selected && "font-medium")}>
                        {entry.title || "Untitled"}
                      </span>
                      <time
                        dateTime={entry.createdAt}
                        className="mt-1 block text-xs text-muted-foreground"
                      >
                        {format(new Date(entry.createdAt), "MMM d, yyyy")}
                      </time>
                      <span className="mt-2 line-clamp-2 block break-words text-xs text-muted-foreground">
                        {entry.body.slice(0, 120)}{entry.body.length > 120 ? "…" : ""}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Editor */}
        <section
          ref={editorRef}
          aria-labelledby="journal-editor-heading"
          aria-busy={saving}
          className="panel min-w-0 scroll-mt-20 p-6"
        >
          <h2 id="journal-editor-heading" className="section-label font-sans">
            {selectedId ? "Editing entry" : "New entry"}
          </h2>

          <div className="mt-4 space-y-6">
            <div>
              <Label htmlFor="journal-title" className="sr-only">Title (optional)</Label>
              <Input
                id="journal-title"
                placeholder="Title (optional)"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="h-12 px-4 text-xl font-medium"
              />
            </div>

            <div>
              <Label htmlFor="journal-body" className="sr-only">Entry</Label>
              <Textarea
                id="journal-body"
                placeholder="Write your thoughts..."
                value={body}
                onChange={e => setBody(e.target.value)}
                className="min-h-64 max-h-[32rem] resize-y text-base leading-relaxed field-sizing-content"
              />
            </div>

            <div className="grid gap-6">
              <div>
                <Label htmlFor="journal-tags" className="section-label mb-1 block font-normal">
                  Tags (comma-separated)
                </Label>
                <Input
                  id="journal-tags"
                  value={tags}
                  onChange={e => setTags(e.target.value)}
                  className="h-11 text-base"
                />
              </div>
              <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="section-label">Mood (optional)</span>
                  {mood && <Button variant="ghost" size="sm" className="h-11" onClick={() => setMood("")}>Clear mood</Button>}
                </div>
                <ScalePicker label="Journal mood" value={mood ? Number(mood) : null} onChange={n => setMood(String(n))} low="Low" high="Great" tone="mood" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button onClick={handleSave} disabled={saving} className="h-11 px-6">
                {saving ? "Saving…" : "Save"}
              </Button>
              <Button variant="outline" onClick={clearEditor} className="h-11">
                New entry
              </Button>
              {selectedId && (
                <Button
                  variant="link"
                  onClick={handleDelete}
                  disabled={saving}
                  className="ml-auto h-11 px-2 text-destructive decoration-destructive/40 hover:text-destructive hover:decoration-destructive"
                >
                  Delete
                </Button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
