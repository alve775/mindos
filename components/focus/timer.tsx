"use client"

import { useState, useEffect, useRef, useSyncExternalStore, useCallback, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { SessionRating } from "@/components/focus/session-rating"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { createFocusSession, rateFocusSession } from "@/app/actions/focus"
import { deleteSessionLocal, getSettings, incrementDistractionLocal, listTasks, startSessionLocal, subscribe, completeSessionLocal, rateSessionLocal } from "@/lib/dataStore"
import type { Task as GuestTask } from "@/lib/dataStore"

type FocusTask = {
  id: string
  title: string
}

type SessionType = "focus" | "short" | "long"

const SESSION_TYPES: SessionType[] = ["focus", "short", "long"]
const SESSION_LABELS: Record<SessionType, string> = {
  focus: "Focus",
  short: "Short break",
  long: "Long break",
}

// The big light-weight readout. role="timer" is not a live region, so it isn't announced every second.
function TimeReadout({ time, label, large = false }: { time: string; label: string; large?: boolean }) {
  return (
    <div
      role="timer"
      aria-label={`${label} time remaining`}
      className={cn(
        "font-extralight tabular-nums leading-none tracking-tight",
        // A 4-digit minute count (up to 1440 is allowed in settings) needs a smaller step on phones
        large ? (time.length > 6 ? "text-7xl sm:text-9xl" : "text-8xl sm:text-9xl") : "text-7xl sm:text-8xl"
      )}
    >
      {time}
    </div>
  )
}

// A 2px hairline that fills with clay as the session runs. Decorative: the readout carries the information.
function ProgressLine({ percent, className }: { percent: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("h-0.5 w-full bg-muted", className)}>
      <div className="h-full bg-clay" style={{ width: `${percent}%` }} />
    </div>
  )
}

// Settings inputs can hold 0, a blank or a fraction; a session must be a whole number of minutes (the server rejects anything else)
const MAX_MINUTES = 24 * 60
function wholeMinutes(value: number | undefined, fallback: number) {
  if (value === undefined || !Number.isFinite(value) || value < 1) return fallback
  return Math.min(Math.round(value), MAX_MINUTES)
}
const MAX_NOTES_LENGTH = 2000

// The finished focus session awaiting a rating. `id` is null while a signed-in session is still
// being saved; `key` identifies the session so a slow save can't attach to a newer one.
type PendingRating = { key: string; id: string | null }

// `heading` and `history` are rendered by the page but shown by the timer, so the whole page can
// fall away while a session is running.
export function FocusTimer({
  tasks,
  autoStart,
  heading,
  history,
}: {
  tasks: FocusTask[]
  autoStart?: boolean
  heading?: ReactNode
  history?: ReactNode
}) {
  const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  const settings = useSyncExternalStore(subscribe, getSettings, getSettings)
  const EMPTY_TASKS: GuestTask[] = []
  const guestTasks = useSyncExternalStore(subscribe, listTasks, () => EMPTY_TASKS)
  const taskOptions = guest ? guestTasks.map(t => ({ id: t.id, title: t.title })) : tasks

  const [sessionType, setSessionType] = useState<SessionType>("focus")
  const baseMinutes = wholeMinutes(settings.pomodoro?.focus, 25)
  const [durationMinutes, setDurationMinutes] = useState(baseMinutes)
  const [timeLeft, setTimeLeft] = useState(baseMinutes * 60)
  const initialStart = autoStart ? new Date() : null
  const [isRunning, setIsRunning] = useState(Boolean(autoStart))
  const [taskId, setTaskId] = useState<string>("none")
  const [startTime, setStartTime] = useState<Date | null>(initialStart)
  const [distractions, setDistractions] = useState(0)
  const [notes, setNotes] = useState("")
  const [sessionId, setSessionId] = useState<string | null>(() => {
    if (!autoStart || !guest || !initialStart) return null
    const created = startSessionLocal({
      startTime: initialStart.toISOString(),
      durationMinutes: baseMinutes,
      type: "focus",
      taskId: undefined,
      notes: "",
    })
    return created.id
  })
  const [completed, setCompleted] = useState(false)
  const [autoBreak, setAutoBreak] = useState(false)
  const [pending, setPending] = useState<PendingRating | null>(null)
  const [savingKey, setSavingKey] = useState<string | null>(null)

  const handleStart = useCallback(() => {
    if (isRunning) return
    setCompleted(false)
    setIsRunning(true)

    // A started session with time left is paused: resume it rather than opening a new one.
    // (Reset and switching type clear startTime, and a finished session leaves timeLeft at 0.)
    const resuming = startTime !== null && timeLeft > 0
    if (resuming) return

    const now = new Date()
    setTimeLeft(durationMinutes * 60)
    setStartTime(now)
    setDistractions(0)
    if (guest) {
      const created = startSessionLocal({
        startTime: now.toISOString(),
        durationMinutes,
        type: sessionType,
        taskId: taskId === "none" ? undefined : taskId,
        notes,
      })
      setSessionId(created.id)
    }
  }, [isRunning, guest, startTime, timeLeft, durationMinutes, sessionType, taskId, notes])

  // Tick once a second while running
  useEffect(() => {
    if (!isRunning) return
    const id = setInterval(() => setTimeLeft(t => Math.max(t - 1, 0)), 1000)
    return () => clearInterval(id)
  }, [isRunning])

  // The session ends when the countdown reaches zero
  useEffect(() => {
    if (!isRunning || timeLeft > 0) return

    const endTime = new Date().toISOString()
    setIsRunning(false)
    setCompleted(true)

    if (guest) {
      if (sessionId) completeSessionLocal(sessionId, endTime)
      if (sessionType === "focus" && sessionId) setPending({ key: sessionId, id: sessionId })
    } else if (sessionType === "focus" && startTime) {
      // Breaks are never saved for signed-in users: they'd be counted as focus time in the score
      const key = startTime.toISOString()
      setPending({ key, id: null })
      createFocusSession({
        task_id: taskId === "none" ? null : taskId,
        start_time: key,
        end_time: endTime,
        planned_minutes: durationMinutes,
        actual_minutes: durationMinutes,
        distraction_count: distractions,
        break_count: 0,
        notes,
      })
        .then(res => {
          if ("error" in res) {
            toast.error(`Couldn't save session: ${res.error}`)
            setPending(p => (p?.key === key ? null : p))
          } else {
            setPending(p => (p?.key === key ? { key, id: res.id } : p))
          }
        })
        .catch(() => {
          toast.error("Couldn't save session. Check your connection.")
          setPending(p => (p?.key === key ? null : p))
        })
    }

    if (autoBreak && sessionType === "focus") {
      const nextMinutes = wholeMinutes(settings.pomodoro?.short, 5)
      const breakStart = new Date()
      setSessionType("short")
      setDurationMinutes(nextMinutes)
      setTimeLeft(nextMinutes * 60)
      setIsRunning(true)
      setStartTime(breakStart)
      setDistractions(0)
      setCompleted(false)
      if (guest) {
        const created = startSessionLocal({
          startTime: breakStart.toISOString(),
          durationMinutes: nextMinutes,
          type: "short",
          taskId: taskId === "none" ? undefined : taskId,
          notes,
        })
        setSessionId(created.id)
      }
    }
  }, [isRunning, timeLeft, guest, sessionId, startTime, durationMinutes, taskId, notes, distractions, autoBreak, sessionType, settings])

  function formatTime(seconds: number) {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  function setType(type: SessionType) {
    const minutes =
      type === "focus"
        ? wholeMinutes(settings.pomodoro?.focus, 25)
        : type === "short"
          ? wholeMinutes(settings.pomodoro?.short, 5)
          : wholeMinutes(settings.pomodoro?.long, 15)
    setSessionType(type)
    setDurationMinutes(minutes)
    setTimeLeft(minutes * 60)
    setIsRunning(false)
    setStartTime(null)
    setDistractions(0)
    setCompleted(false)
    discardUnfinishedGuestSession()
  }

  function handlePause() {
    setIsRunning(false)
  }

  function handleReset() {
    setIsRunning(false)
    setTimeLeft(durationMinutes * 60)
    setStartTime(null)
    setDistractions(0)
    setCompleted(false)
    discardUnfinishedGuestSession()
  }

  // Reset/switching type abandons a guest session that was started but never finished.
  // A finished one (`completed`) is real history and must survive.
  function discardUnfinishedGuestSession() {
    if (sessionId && !completed) deleteSessionLocal(sessionId)
    setSessionId(null)
  }

  function handleDistraction() {
    // Only count against a session that is in progress, never a finished one
    if (!startTime || completed) return
    setDistractions(d => d + 1)
    if (guest && sessionId) incrementDistractionLocal(sessionId)
  }

  async function handleRate(ratings: { difficulty: number; focus: number }) {
    if (!pending?.id) return
    const { key, id } = pending
    const clearIfCurrent = () => setPending(p => (p?.key === key ? null : p))

    if (guest) {
      rateSessionLocal(id, { perceivedDifficulty: ratings.difficulty, perceivedFocus: ratings.focus })
      toast.success("Rating saved")
      clearIfCurrent()
      return
    }
    setSavingKey(key)
    try {
      const res = await rateFocusSession(id, {
        perceived_difficulty: ratings.difficulty,
        perceived_focus: ratings.focus,
      })
      if (res.error) {
        toast.error(res.error)
      } else {
        toast.success("Rating saved")
        clearIfCurrent()
      }
    } catch {
      toast.error("Couldn't save rating. Check your connection.")
    } finally {
      setSavingKey(k => (k === key ? null : k))
    }
  }

  // Display-only values (nothing below feeds back into the timer logic)
  const totalSeconds = durationMinutes * 60
  const progress = Math.min(100, Math.max(0, ((totalSeconds - timeLeft) / totalSeconds) * 100))
  const typeLabel = SESSION_LABELS[sessionType]
  const paused = !isRunning && startTime !== null && timeLeft > 0
  const taskTitle = taskId === "none" ? undefined : taskOptions.find(t => t.id === taskId)?.title
  const time = formatTime(timeLeft)

  // The two views swap when the run state changes, and the rating panel disappears once it is saved
  // or skipped. Either unmounts the control that had focus, so hand focus to the primary control
  // and keyboard users keep their place. Focus is only moved when it would otherwise be lost,
  // never taken from something else the user is on.
  const primaryRef = useRef<HTMLButtonElement>(null)
  const wasRunning = useRef(isRunning)
  const hadPending = useRef(pending !== null)
  useEffect(() => {
    const changed = wasRunning.current !== isRunning || (hadPending.current && pending === null)
    wasRunning.current = isRunning
    hadPending.current = pending !== null
    if (!changed) return
    const active = document.activeElement
    if (!active || active === document.body) primaryRef.current?.focus()
  }, [isRunning, pending])

  return (
    <div className="mx-auto w-full max-w-xl">
      {/* The page title stays available to assistive tech but leaves the screen while running */}
      <div className={isRunning ? "sr-only" : undefined}>{heading}</div>

      {isRunning ? (
        /* Running: the page empties to the time, one quiet line, the hairline and Pause */
        <div className="animate-fade-in-up flex min-h-[60vh] flex-col items-center justify-center text-center">
          <TimeReadout time={time} label={typeLabel} large />
          <p className="mt-5 max-w-full truncate text-sm text-muted-foreground" title={taskTitle}>
            {typeLabel} · {taskTitle ?? "No task"}
          </p>
          <ProgressLine percent={progress} className="mt-8 max-w-xs" />
          <Button ref={primaryRef} variant="outline" size="lg" className="mt-10 min-w-32" onClick={handlePause}>
            Pause
          </Button>
          <Button
            variant="ghost"
            className="mt-3 h-11 text-muted-foreground hover:text-foreground"
            onClick={handleDistraction}
          >
            Note a distraction ({distractions})
          </Button>
          <span role="status" className="sr-only">
            {distractions > 0 ? `${distractions} ${distractions === 1 ? "distraction" : "distractions"} noted` : ""}
          </span>
        </div>
      ) : (
        /* Idle, paused or finished: type, time, progress and the start control */
        <div className="animate-fade-in-up flex flex-col items-center pt-4 text-center sm:pt-8">
          <div role="group" aria-label="Session type" className="flex items-center justify-center gap-4 sm:gap-8">
            {SESSION_TYPES.map(type => {
              const selected = sessionType === type
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setType(type)}
                  className="min-h-11 rounded-sm px-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <span
                    className={cn(
                      "border-b-[1.5px] pb-1",
                      selected ? "border-clay text-foreground" : "border-transparent text-muted-foreground"
                    )}
                  >
                    {SESSION_LABELS[type]}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="mt-10">
            <TimeReadout time={time} label={typeLabel} />
          </div>
          <ProgressLine percent={progress} className="mt-8 max-w-sm" />

          <div className="mt-10 flex items-center justify-center gap-2">
            <Button ref={primaryRef} size="lg" className="min-w-32" onClick={handleStart}>
              {paused ? "Resume" : "Start"}
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="text-muted-foreground hover:text-foreground"
              onClick={handleReset}
            >
              Reset
            </Button>
          </div>
        </div>
      )}

      {/* Always mounted so the confirmation is announced when it appears */}
      <div role="status">
        {completed && !isRunning && (
          <p className="animate-fade-in-up mt-8 text-center text-sm text-muted-foreground">
            {sessionType === "focus" ? "Session complete." : "Break complete."}
          </p>
        )}
      </div>

      {!isRunning && (
        <>
          {/* Rate the session that just ended */}
          {pending && (
            <div className="mx-auto mt-10 w-full max-w-sm">
              <SessionRating
                key={pending.key}
                ready={pending.id !== null}
                saving={savingKey === pending.key}
                onSave={handleRate}
                onSkip={() => setPending(null)}
              />
            </div>
          )}

          {/* Task, notes and auto-break */}
          <div className="animate-fade-in-up mx-auto mt-12 w-full max-w-sm space-y-8">
            <div>
              <Label htmlFor="focus-task" className="section-label block font-normal">
                Task
              </Label>
              <Select value={taskId} onValueChange={setTaskId} disabled={isRunning && startTime !== null}>
                <SelectTrigger id="focus-task" className="field-line h-11 px-0">
                  <SelectValue placeholder="Select a task" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No specific task</SelectItem>
                  {taskOptions.map(t => <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="focus-notes" className="section-label block font-normal">
                Working on
              </Label>
              <Textarea
                id="focus-notes"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                maxLength={MAX_NOTES_LENGTH}
                placeholder="What are you working on?"
                className="field-line min-h-0 resize-none px-0"
                rows={2}
              />
            </div>

            <div className="flex items-center gap-3">
              <Checkbox id="focus-auto-break" checked={autoBreak} onCheckedChange={(v) => setAutoBreak(Boolean(v))} />
              <Label htmlFor="focus-auto-break" className="flex-1 cursor-pointer py-3 font-normal text-muted-foreground">
                Auto-start break after focus
              </Label>
            </div>
          </div>

          {history && <div className="animate-fade-in-up mt-16">{history}</div>}
        </>
      )}
    </div>
  )
}
