"use client"

import { useGuestMode } from "@/components/guest-mode-provider"
import { useModeGuard } from "@/components/guest/use-mode-guard"
import { useLocalDate } from "@/components/shell/use-local-date"
import { Suggestion, SupportLink } from "@/components/wellbeing/suggestion"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { ScalePicker } from "@/components/ui/scale-picker"
import { Label } from "@/components/ui/label"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"
import { addJournalEntry, deleteJournalEntryLocal, listCheckins, listJournal, subscribe, updateJournalEntryLocal } from "@/lib/dataStore"
import { tryGuestMutation } from "@/lib/guest-storage-feedback"
import { createJournalEntry, deleteJournalEntry, updateJournalEntry } from "@/app/actions/journal"
import { publishTabUnsaved } from "@/lib/account-channel"
import type { Checkin, JournalEntry as GuestJournal } from "@/lib/dataStore"
import { QUICK_TAGS } from "@/lib/wellbeing"
import { cn } from "@/lib/utils"

export interface JournalViewProps {
  /** The account these entries belong to. Leave out for browser-only journals. */
  accountId?: string
  serverToday: string
  serverCheckin: {
    date: string
    mood: number
    energy: number
    stress: number
    sleep_hours: number | string | null
  } | null
  initialEntries: Array<{
    id: string
    entry_date: string
    created_at: string
    title: string | null
    content: string
    tags: string[] | null
    mood: number | null
  }>
  syncError?: boolean
  retrying?: boolean
  onRetry?: () => void
  /** Another account is logged in now. Shows only this draft, read-only, and nothing that was saved. */
  held?: boolean
  /** Told whether the editor holds unsaved text worth keeping. */
  onUnsavedChange?: (unsaved: boolean) => void
  /** Told when the server refuses a change because `accountId` is no longer the one logged in. */
  onAccountChanged?: (accountId: string) => void
}

/** One open editor session. `id` is the entry it saves to, `edits` counts changes made to it. */
type Draft = { id: string | null; edits: number }
type Mutation = { draft: Draft; edits: number; sent: boolean; settled: boolean; late: boolean; noticeId?: string | number }

const MUTATION_TIMEOUT_MS = 15_000
const LOST_CONNECTION = "MindOS couldn't confirm that change. Your text is still here. Check your connection, then try again."
const NOT_SENT = "MindOS is still waiting to hear about an earlier change, which may have succeeded. This one was not sent. Your text is still here. Try again in a moment, or copy your text and reload."
const unconfirmed = (action: "save" | "delete") =>
  `MindOS hasn't heard back, so the outcome of that ${action} is unknown. It may have succeeded. Your text is still here. Copy it before you open another entry or reload.`
const EMPTY_ENTRIES: GuestJournal[] = []
const EMPTY_CHECKINS: Checkin[] = []
let lastGuestSnapshot: GuestJournal[] = EMPTY_ENTRIES
const noEntries = () => EMPTY_ENTRIES
const noCheckins = () => EMPTY_CHECKINS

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

// Plain text plus one read-only field. No part of it can be saved, so it can't reach the other account.
function HeldDraft({ title, body, tags, mood }: { title: string; body: string; tags: string[]; mood: string }) {
  return (
    <section aria-labelledby="held-draft-heading" className="panel max-w-2xl p-6 sm:p-10">
      <h1 id="held-draft-heading" className="text-[28px] leading-tight sm:text-[34px]">Your unsaved draft</h1>
      <p role="alert" className="mt-4 text-base leading-relaxed text-muted-foreground">
        A different account was logged in while this draft was open. It can&apos;t be saved here. Copy anything you
        want to keep, then reload to open the current account&apos;s journal. Reloading discards this draft.
      </p>
      <div className="mt-6 space-y-4">
        {title.trim() && <p className="break-words text-xl font-medium">{title}</p>}
        {body.trim() && (
          <>
            <Label htmlFor="held-draft-body" className="sr-only">Unsaved entry, read-only</Label>
            <Textarea
              id="held-draft-body"
              readOnly
              autoComplete="off"
              value={body}
              className="min-h-64 max-h-[32rem] resize-y text-base leading-relaxed field-sizing-content"
            />
          </>
        )}
        {tags.length > 0 && <p className="break-words text-sm text-muted-foreground">Tags: {tags.join(", ")}</p>}
        {mood && <p className="text-sm text-muted-foreground">Mood: {mood}</p>}
      </div>
      <Button type="button" className="mt-7 h-11 px-6" onClick={() => window.location.reload()}>Reload</Button>
    </section>
  )
}

export function JournalView({ accountId = "", initialEntries, serverToday, serverCheckin, syncError = false, retrying = false, onRetry, held = false, onUnsavedChange, onAccountChanged }: JournalViewProps) {
  const guest = useGuestMode()
  const today = useLocalDate(serverToday)
  // An account journal never reads what this browser has saved
  const checkins = useSyncExternalStore(subscribe, guest ? listCheckins : noCheckins, noCheckins)
  const checkin = guest ? checkins.find(c => c.date === today)
    : serverCheckin?.date === today ? {
      mood: serverCheckin.mood, energy: serverCheckin.energy,
      stress: serverCheckin.stress,
      sleepHours: serverCheckin.sleep_hours == null ? null : Number(serverCheckin.sleep_hours),
    } : null
  const guestEntries = useSyncExternalStore(subscribe, guest ? getGuestJournalSnapshot : noEntries, noEntries)
  const entries = guest
    ? guestEntries.map(e => ({
        ...e,
        entryDate: format(new Date(e.createdAt), "yyyy-MM-dd"),
      }))
    : initialEntries.map(e => ({
        id: e.id,
        createdAt: e.created_at,
        entryDate: e.entry_date,
        title: e.title ?? "",
        body: e.content,
        tags: e.tags ?? [],
        mood: e.mood ?? undefined,
      }))

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [tags, setTags] = useState("")
  const tagsArr = tags.split(",").map(t => t.trim()).filter(Boolean)
  const [mood, setMood] = useState("")
  // The transition stays pending until the refreshed list is on screen, which a stuck request or an
  // entangled router update can put off forever. The lock has its own time limit.
  const [mutating, startMutating] = useTransition()
  const [lockExpired, setLockExpired] = useState(false)
  const saving = mutating && !lockExpired
  const editorRef = useRef<HTMLElement | null>(null)
  const draftRef = useRef<Draft>({ id: null, edits: 0 })
  const lastMutationRef = useRef<{ mutation: Mutation; finished: Promise<void> } | null>(null)

  const sorted = useMemo(() => {
    return [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [entries])
  const selected = sorted.find(entry => entry.id === selectedId)
  const isTodayEntry = !selected || selected.entryDate === today
  const hasDraftContent = Boolean(title.trim() || body.trim() || tagsArr.length > 0 || mood !== "")
  // Accounts save text trimmed, so spaces around it are not an unsaved change
  const asSaved = (text: string) => (guest ? text : text.trim())
  const hasUnsavedText = held || (selected
    ? asSaved(title) !== asSaved(selected.title || "") || asSaved(body) !== asSaved(selected.body || "") ||
      tagsArr.join() !== (selected.tags || []).join() || mood !== (selected.mood ? String(selected.mood) : "")
    : hasDraftContent)
  useModeGuard({ unsaved: () => (hasUnsavedText ? "Your unsaved journal text" : null) })
  useEffect(() => {
    if (guest || !accountId) return
    return publishTabUnsaved(hasUnsavedText)
  }, [guest, accountId, hasUnsavedText])
  const worthKeeping = hasUnsavedText && hasDraftContent
  useEffect(() => {
    onUnsavedChange?.(worthKeeping)
  }, [onUnsavedChange, worthKeeping])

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

  function startNewDraft(id: string | null) {
    draftRef.current = { id, edits: 0 }
  }

  function markEdited() {
    draftRef.current.edits += 1
  }

  function editTitle(value: string) {
    markEdited()
    setTitle(value)
  }

  function editBody(value: string) {
    markEdited()
    setBody(value)
  }

  function editTags(value: string) {
    markEdited()
    setTags(value)
  }

  function editMood(value: string) {
    markEdited()
    setMood(value)
  }

  function loadEntry(id: string) {
    const entry = sorted.find(e => e.id === id)
    if (!entry) return
    startNewDraft(id)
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
    startNewDraft(null)
    setSelectedId(null)
    setTitle("")
    setBody("")
    setTags("")
    setMood("")
  }

  // Only for leaving a draft by hand. Resets after a delete go straight to clearEditor.
  function confirmDiscard() {
    return !hasUnsavedText || window.confirm("Your unsaved journal text will be lost. Continue?")
  }

  // Changes which entry a draft saves to. The screen follows only while that draft is still open.
  function linkDraft(draft: Draft, id: string | null) {
    draft.id = id
    if (draftRef.current === draft) setSelectedId(id)
  }

  // A late answer replaces the "outcome unknown" notice instead of contradicting it.
  function notify(kind: "success" | "error", mutation: Mutation, message: string) {
    toast[kind](message, mutation.late ? { id: mutation.noticeId } : undefined)
  }

  function reportFailure(mutation: Mutation, message: string) {
    const open = draftRef.current === mutation.draft
    notify("error", mutation, open ? message : `About an earlier entry: ${message}`)
  }

  // Runs one account change at a time. `send` reads draft.id only once earlier changes have settled, so a
  // retry after a slow create updates the entry that create made instead of adding a second one.
  function mutate(action: "save" | "delete", send: (mutation: Mutation) => Promise<void>) {
    const draft = draftRef.current
    const previous = lastMutationRef.current?.finished
    const mutation: Mutation = { draft, edits: draft.edits, sent: false, settled: false, late: false }

    setTimeout(() => {
      if (lastMutationRef.current?.mutation === mutation) setLockExpired(true)
      if (mutation.settled) return
      mutation.late = true
      mutation.noticeId = toast.error(mutation.sent ? unconfirmed(action) : NOT_SENT, { duration: 20_000 })
    }, MUTATION_TIMEOUT_MS)

    const finished = (async () => {
      await previous
      // Already reported as not sent; sending it now would be a surprise
      if (mutation.late) return
      mutation.sent = true
      try {
        await send(mutation)
      } catch {
        // An uncaught error here would replace the page and lose the text
        reportFailure(mutation, draftRef.current === draft ? LOST_CONNECTION : "MindOS couldn't confirm that change.")
      } finally {
        mutation.settled = true
      }
    })()
    lastMutationRef.current = { mutation, finished }
    setLockExpired(false)
    startMutating(() => finished)
  }

  function handleSave() {
    if (!body.trim() || saving) return
    const moodVal = mood ? Math.round(Math.max(1, Math.min(10, Number(mood)))) : undefined

    if (guest) {
      if (selectedId) {
        const result = tryGuestMutation(() => updateJournalEntryLocal(selectedId, { title, body, tags: tagsArr, mood: moodVal }))
        if (!result.success) return
        if (!result.value) {
          setSelectedId(null)
          toast.error("That entry no longer exists. Save again to keep this text as a new entry.")
          return
        }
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

    // Signed in: revalidatePath in the action refreshes initialEntries
    const input = { title, content: body, tags: tagsArr, mood: moodVal }
    mutate("save", async mutation => {
      const { draft } = mutation
      const updating = draft.id !== null
      let savedId = draft.id
      let failure: { error: string; code: string } | null = null
      if (draft.id !== null) {
        const res = await updateJournalEntry(accountId, draft.id, input)
        if (res.error !== undefined) failure = res
      } else {
        const res = await createJournalEntry(accountId, input)
        if (res.error !== undefined) failure = res
        else savedId = res.id
      }

      const open = draftRef.current === draft
      if (failure) {
        if (failure.code === "ACCOUNT_CHANGED") onAccountChanged?.(accountId)
        const gone = updating && failure.code === "NOT_FOUND"
        if (gone) linkDraft(draft, null)
        reportFailure(mutation, gone && open
          ? "That entry no longer exists. Save again to keep this text as a new entry."
          : failure.error)
        return
      }
      // Same draft: keep editing it as this entry even if more text arrived meanwhile.
      linkDraft(draft, savedId)
      if (open && draft.edits === mutation.edits) {
        notify("success", mutation, updating ? "Entry updated" : "Entry saved")
      } else if (mutation.late) {
        notify("success", mutation, open
          ? "Your earlier save went through. Your newer changes aren't saved yet."
          : "Your earlier save went through.")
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

    mutate("delete", async mutation => {
      const { draft } = mutation
      // An earlier delete that was slow to answer has already removed it
      if (draft.id === null) return
      const res = await deleteJournalEntry(accountId, draft.id)
      const open = draftRef.current === draft
      if (res.error !== undefined) {
        if (res.code === "ACCOUNT_CHANGED") onAccountChanged?.(accountId)
        if (res.code === "NOT_FOUND") linkDraft(draft, null)
        reportFailure(mutation, res.error)
      } else if (open && !mutation.late && draft.edits === mutation.edits) {
        clearEditor()
        toast.success("Entry deleted")
      } else {
        // Keep the text as a new draft: it was typed during the delete, or we said it would stay.
        linkDraft(draft, null)
        notify("success", mutation, !mutation.late ? "Entry deleted" : open
          ? "Entry deleted. The text in the editor is no longer saved."
          : "Your earlier delete went through.")
      }
    })
  }

  if (held) return <HeldDraft title={title} body={body} tags={tagsArr} mood={mood} />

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
                      onClick={() => { if (confirmDiscard()) loadEntry(entry.id) }}
                      disabled={saving}
                      aria-current={selected ? "true" : undefined}
                      className={cn(
                        "block min-h-11 w-full rounded-[14px] px-3 py-3 text-left transition-colors hover:bg-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60",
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

          {syncError && (
            <div key="journal-sync-error" role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-muted px-4 py-3 text-sm">
              <p className="min-w-0 flex-1 basis-64 text-muted-foreground">
                <strong className="font-semibold text-foreground">Your account journal can&apos;t be reached.</strong>{" "}
                Your draft is still here. Check your connection, then try again.
              </p>
              {onRetry && (
                <Button type="button" variant="outline" size="sm" className="h-9 shrink-0" onClick={onRetry} disabled={retrying}>
                  {retrying ? "Trying again…" : "Try again"}
                </Button>
              )}
            </div>
          )}

          <div key="journal-editor-fields" className="mt-4 space-y-6">
            <div>
              <Label htmlFor="journal-title" className="sr-only">Title (optional)</Label>
              <Input
                id="journal-title"
                placeholder="Title (optional)"
                value={title}
                onChange={e => editTitle(e.target.value)}
                className="h-12 px-4 text-xl font-medium"
              />
            </div>

            <div>
              <Label htmlFor="journal-body" className="sr-only">Entry</Label>
              <Textarea
                id="journal-body"
                placeholder="Write your thoughts..."
                value={body}
                onChange={e => editBody(e.target.value)}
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
                  onChange={e => editTags(e.target.value)}
                  className="h-11 text-base"
                />
                <div role="group" aria-label="Quick tags" className="mt-2 flex flex-wrap gap-x-2 gap-y-1">
                  {QUICK_TAGS.map(tag => {
                    const matches = (value: string) => value.toLowerCase() === tag.toLowerCase()
                    const selected = tagsArr.some(matches)
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => editTags((selected ? tagsArr.filter(t => !matches(t)) : [...tagsArr, tag]).join(", "))}
                        className="min-h-10 rounded-full border border-edge px-3 py-1.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-foreground aria-pressed:text-background"
                      >
                        {tag}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="section-label">Mood (optional)</span>
                  {mood && <Button variant="ghost" size="sm" className="h-11" onClick={() => editMood("")}>Clear mood</Button>}
                </div>
                <ScalePicker label="Journal mood" value={mood ? Number(mood) : null} onChange={n => editMood(String(n))} low="Low" high="Great" tone="mood" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button onClick={handleSave} disabled={saving} className="h-11 px-6">
                {saving ? "Saving…" : "Save"}
              </Button>
              <Button variant="outline" onClick={() => { if (confirmDiscard()) clearEditor() }} disabled={saving} className="h-11">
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
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-edge pt-4">
              <div className="max-w-sm">
                <h3 className="font-medium">Want a small next step?</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {isTodayEntry && (guest || checkin)
                    ? "Uses this entry’s tags and mood plus today’s check-in. No text analysis."
                    : "Uses this entry’s tags and mood. No text analysis."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4">
                <Suggestion
                  key={selected ? selected.id : today}
                  entryDate={selected && format(parseISO(selected.entryDate), "MMM d, yyyy")}
                  input={{ tags: tagsArr, journalMood: mood ? Number(mood) : null, checkin: isTodayEntry ? checkin : null }}
                />
                <SupportLink />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
