"use client"

import { useGuestMode } from "@/components/guest-mode-provider"
import { useState, useEffect, useRef, useSyncExternalStore, useCallback, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { useModeGuard } from "@/components/guest/use-mode-guard"
import { SessionRating } from "@/components/focus/session-rating"
import { Dial } from "@/components/focus/dial"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { createFocusSession, rateFocusSession } from "@/app/actions/focus"
import { deleteSessionLocal, getSettings, incrementDistractionLocal, listTasks, startSessionLocal, subscribe, completeSessionLocal, rateSessionLocal } from "@/lib/dataStore"
import type { Task as GuestTask, Settings } from "@/lib/dataStore"
import { tryGuestMutation } from "@/lib/guest-storage-feedback"
import { showMetricsWarning } from "@/lib/metrics-feedback"
import { sessionMinutes, type SessionType } from "@/lib/focus-duration"

type FocusTask = {
  id: string
  title: string
}

const SESSION_TYPES: SessionType[] = ["focus", "short", "long"]
const SESSION_LABELS: Record<SessionType, string> = {
  focus: "Focus",
  short: "Short break",
  long: "Long break",
}

const MAX_NOTES_LENGTH = 2000
const SESSION_GONE = "That session no longer exists, so it was not saved."
const EMPTY_TASKS: GuestTask[] = []
const SERVER_SETTINGS: Settings = {}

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
  minutesOverride,
}: {
  tasks: FocusTask[]
  autoStart?: boolean
  heading?: ReactNode
  history?: ReactNode
  // A one-off length (from ?minutes=) for the first session only; switching type reads settings again
  minutesOverride?: number | null
}) {
  const guest = useGuestMode()
  const settings = useSyncExternalStore(subscribe, getSettings, () => SERVER_SETTINGS)
  const guestTasks = useSyncExternalStore(subscribe, listTasks, () => EMPTY_TASKS)
  const taskOptions = guest ? guestTasks.map(t => ({ id: t.id, title: t.title })) : tasks

  const [sessionType, setSessionType] = useState<SessionType>("focus")
  const baseMinutes = sessionMinutes(settings.pomodoro, "focus", minutesOverride)
  const [activeMinutes, setDurationMinutes] = useState(baseMinutes)
  const [overrideAvailable, setOverrideAvailable] = useState(true)
  const [timeLeft, setTimeLeft] = useState(baseMinutes * 60)
  // The countdown itself. Ticks read and write this, because two can run before React renders `timeLeft`.
  const secondsLeft = useRef(0)
  const setCountdown = useCallback((seconds: number) => {
    secondsLeft.current = seconds
    setTimeLeft(seconds)
  }, [])
  const [isRunning, setIsRunning] = useState(false)
  const [taskId, setTaskId] = useState<string>("none")
  const [startTime, setStartTime] = useState<Date | null>(null)
  const [distractions, setDistractions] = useState(0)
  const [notes, setNotes] = useState("")
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [completed, setCompleted] = useState(false)
  const [autoBreak, setAutoBreak] = useState(false)
  const [pending, setPending] = useState<PendingRating | null>(null)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [unsavedCompletion, setUnsavedCompletion] = useState<{ id: string; endTime: string; type: SessionType } | null>(null)
  const autoStartAttempted = useRef(false)
  // Idle duration derives from the hydrated settings, while a started/paused/finished
  // session keeps its original duration even if settings change in another tab.
  const durationMinutes = startTime !== null
    ? activeMinutes
    : sessionMinutes(settings.pomodoro, sessionType, overrideAvailable ? minutesOverride : null)
  const remainingSeconds = startTime !== null ? timeLeft : durationMinutes * 60

  const handleStart = useCallback(() => {
    if (isRunning || unsavedCompletion) return

    // A started session with time left is paused: resume it rather than opening a new one.
    // (Reset and switching type clear startTime, and a finished session leaves timeLeft at 0.)
    const resuming = startTime !== null && timeLeft > 0
    if (resuming) {
      setIsRunning(true)
      return
    }

    const now = new Date()
    // Read the browser store at the start boundary: autostart's first effect can run
    // before useSyncExternalStore has replaced the server's default snapshot.
    const nextMinutes = sessionMinutes(getSettings().pomodoro, sessionType, overrideAvailable ? minutesOverride : null)
    if (guest) {
      const result = tryGuestMutation(() => startSessionLocal({
        startTime: now.toISOString(),
        durationMinutes: nextMinutes,
        type: sessionType,
        taskId: taskId === "none" ? undefined : taskId,
        notes,
      }))
      if (!result.success) return
      setSessionId(result.value.id)
    }
    setOverrideAvailable(false)
    setDurationMinutes(nextMinutes)
    setCountdown(nextMinutes * 60)
    setStartTime(now)
    setDistractions(0)
    setCompleted(false)
    setIsRunning(true)
  }, [isRunning, guest, startTime, timeLeft, overrideAvailable, minutesOverride, sessionType, taskId, notes, unsavedCompletion, setCountdown])

  // Starting is a side effect, not a render-time initializer. This also catches failed
  // guest storage writes during autostart and avoids duplicate sessions in Strict Mode.
  useEffect(() => {
    if (!autoStart || autoStartAttempted.current) return
    autoStartAttempted.current = true
    handleStart()
  }, [autoStart, handleStart])

  // Tick once a second while running. The tick that reaches zero ends the session, and any late tick
  // after it does nothing. An auto-started break refills the countdown, so the same interval carries on.
  const finishRef = useRef(() => {})
  useEffect(() => {
    if (!isRunning) return
    const id = setInterval(() => {
      if (secondsLeft.current <= 0) return
      setCountdown(secondsLeft.current - 1)
      if (secondsLeft.current === 0) finishRef.current()
    }, 1000)
    return () => clearInterval(id)
  }, [isRunning, setCountdown])

  function finishSession() {
    const endTime = new Date().toISOString()
    setIsRunning(false)
    setCompleted(true)

    if (guest) {
      if (sessionId) {
        const result = tryGuestMutation(() => completeSessionLocal(sessionId, endTime))
        if (!result.success) {
          setUnsavedCompletion({ id: sessionId, endTime, type: sessionType })
          return
        }
        if (!result.value) {
          setSessionId(null)
          toast.error(SESSION_GONE)
          return
        }
      }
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
            if (res.warning && res.metricsDate) showMetricsWarning(res.warning, res.metricsDate)
          }
        })
        .catch(() => {
          toast.error("Couldn't save session. Check your connection.")
          setPending(p => (p?.key === key ? null : p))
        })
    }

    if (autoBreak && sessionType === "focus") {
      const nextMinutes = sessionMinutes(getSettings().pomodoro, "short")
      const breakStart = new Date()
      if (guest) {
        const result = tryGuestMutation(() => startSessionLocal({
          startTime: breakStart.toISOString(),
          durationMinutes: nextMinutes,
          type: "short",
          taskId: taskId === "none" ? undefined : taskId,
          notes,
        }))
        if (!result.success) return
        setSessionId(result.value.id)
      }
      setSessionType("short")
      setDurationMinutes(nextMinutes)
      setCountdown(nextMinutes * 60)
      setIsRunning(true)
      setStartTime(breakStart)
      setDistractions(0)
      setCompleted(false)
    }
  }
  // The interval outlives a render, so it calls the latest version
  useEffect(() => {
    finishRef.current = finishSession
  })

  function formatTime(seconds: number) {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  function setType(type: SessionType) {
    if (unsavedCompletion || !discardUnfinishedGuestSession()) return
    const minutes = sessionMinutes(getSettings().pomodoro, type)
    setOverrideAvailable(false)
    setSessionType(type)
    setDurationMinutes(minutes)
    setCountdown(minutes * 60)
    setIsRunning(false)
    setStartTime(null)
    setDistractions(0)
    setCompleted(false)
  }

  function handlePause() {
    setIsRunning(false)
  }

  function handleReset() {
    if (unsavedCompletion || !discardUnfinishedGuestSession()) return
    const minutes = sessionMinutes(getSettings().pomodoro, sessionType)
    setOverrideAvailable(false)
    setDurationMinutes(minutes)
    setIsRunning(false)
    setCountdown(minutes * 60)
    setStartTime(null)
    setDistractions(0)
    setCompleted(false)
  }

  // Reset/switching type abandons a guest session that was started but never finished.
  // A finished one (`completed`) is real history and must survive.
  function discardUnfinishedGuestSession() {
    if (sessionId && !completed && !tryGuestMutation(() => deleteSessionLocal(sessionId)).success) return false
    setSessionId(null)
    return true
  }

  // The timer's state lives only in this component, so leaving the page (navigating away, closing
  // or reloading the tab) ends a guest session for good. Signed-in mode never stores an unfinished
  // session, so the guest one is dropped too instead of staying "In progress" forever. A finished
  // session, or one still waiting on a storage retry, is real history and is kept.
  const abandonRef = useRef(() => {})
  const abandoned = useRef(false)
  useEffect(() => {
    abandonRef.current = () => {
      if (sessionId && !completed && !unsavedCompletion) deleteSessionLocal(sessionId)
    }
  })
  useEffect(() => {
    if (!guest) return
    const abandon = () => {
      // Best effort: if storage is unavailable the page is going away anyway, so there is no one to tell
      if (abandoned.current) return
      try { abandonRef.current() } catch {}
    }
    // A page kept in the back/forward cache can return with its timer still running, so leave it be
    const onPageHide = (event: PageTransitionEvent) => {
      if (!event.persisted) abandon()
    }
    window.addEventListener("pagehide", onPageHide)
    return () => {
      window.removeEventListener("pagehide", onPageHide)
      abandon()
    }
  }, [guest])

  // Switching between demo and personal data: clean up now, while the session's own store is active.
  useModeGuard({
    unsaved: () => unsavedCompletion ? "Your unsaved focus session"
      : startTime !== null && !completed ? "Your unfinished timer" : null,
    discard: () => {
      if (abandoned.current) return
      try { abandonRef.current() } catch {}
      abandoned.current = true
    },
  })

  function retryCompletion() {
    if (!unsavedCompletion) return
    const { id, endTime, type } = unsavedCompletion
    const result = tryGuestMutation(() => completeSessionLocal(id, endTime))
    if (!result.success) return
    setUnsavedCompletion(null)
    if (!result.value) {
      toast.error(SESSION_GONE)
      return
    }
    if (type === "focus") setPending({ key: id, id })
    toast.success("Session saved")
  }

  function handleDistraction() {
    // Only count against a session that is in progress, never a finished one
    if (!startTime || completed) return
    if (guest && sessionId && !tryGuestMutation(() => incrementDistractionLocal(sessionId)).success) return
    setDistractions(d => d + 1)
  }

  async function handleRate(ratings: { difficulty: number; focus: number }) {
    if (!pending?.id) return
    const { key, id } = pending
    const clearIfCurrent = () => setPending(p => (p?.key === key ? null : p))

    if (guest) {
      const result = tryGuestMutation(() => rateSessionLocal(id, { perceivedDifficulty: ratings.difficulty, perceivedFocus: ratings.focus }))
      if (!result.success) return
      if (result.value) toast.success("Rating saved")
      else toast.error("That session no longer exists, so the rating was not saved.")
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
        if (res.warning && res.metricsDate) showMetricsWarning(res.warning, res.metricsDate)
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
  const progress = Math.min(100, Math.max(0, ((totalSeconds - remainingSeconds) / totalSeconds) * 100))
  const typeLabel = SESSION_LABELS[sessionType]
  const paused = !isRunning && startTime !== null && timeLeft > 0
  const taskTitle = taskId === "none" ? undefined : taskOptions.find(t => t.id === taskId)?.title
  const time = formatTime(remainingSeconds)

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
    <div className="w-full space-y-6">
      {/* Keep the page heading available to assistive tech during a running session. */}
      <div className={isRunning ? "sr-only" : undefined}>{heading}</div>

      <div className={cn("grid gap-4", !isRunning && "lg:grid-cols-[minmax(0,1fr)_380px]")}>
        <section aria-label="Focus timer" className="panel grid min-w-0 justify-items-center px-4 py-8 sm:px-6">
          {!isRunning && (
            <div role="group" aria-label="Session type" className="inline-flex max-w-full flex-wrap justify-center rounded-full bg-panel p-1 shadow-[inset_0_0_0_1px_var(--edge)]">
              {SESSION_TYPES.map(type => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={sessionType === type}
                  disabled={Boolean(unsavedCompletion)}
                  onClick={() => setType(type)}
                  className={cn(
                    "min-h-11 rounded-full px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] disabled:opacity-50 sm:px-[18px]",
                    sessionType === type ? "bg-foreground text-background" : "text-foreground/80 hover:text-foreground",
                  )}
                >
                  {SESSION_LABELS[type]}
                </button>
              ))}
            </div>
          )}

          {/* Keep the dial mounted across Start/Pause/Resume; entrance runs once, not every tick. */}
          <Dial
            percent={progress}
            time={time}
            caption={isRunning ? `${typeLabel}, ${taskTitle ?? "no task"}` : `${Math.round((totalSeconds - remainingSeconds) / 60)} of ${durationMinutes} minutes`}
            label={typeLabel}
          />

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button ref={primaryRef} size="lg" className="min-w-32" onClick={isRunning ? handlePause : handleStart} disabled={Boolean(unsavedCompletion)}>
              {isRunning ? "Pause" : paused ? "Resume" : "Start"}
            </Button>
            {!isRunning && <Button variant="outline" size="lg" onClick={handleReset} disabled={Boolean(unsavedCompletion)}>Reset</Button>}
          </div>
          {isRunning && (
            <Button variant="outline" size="lg" className="mt-3" onClick={handleDistraction}>
              Note a distraction ({distractions})
            </Button>
          )}
          <span role="status" className="sr-only">
            {distractions > 0 ? `${distractions} ${distractions === 1 ? "distraction" : "distractions"} noted` : ""}
          </span>
          <div role="status">
            {completed && !isRunning && (
              <p className="mt-6 text-center text-sm text-muted-foreground">
                {sessionType === "focus" ? "Session complete." : "Break complete."}
              </p>
            )}
          </div>
          {unsavedCompletion && !isRunning && (
            <div role="alert" className="mt-6 max-w-sm text-center text-sm">
              <p>Your finished session has not been saved. Keep this page open and retry after allowing browser storage or freeing space.</p>
              <Button variant="outline" size="lg" className="mt-3" onClick={retryCompletion}>Retry saving session</Button>
            </div>
          )}
        </section>

        {!isRunning && (
          <div className="min-w-0 space-y-4">
            {pending && (
              <SessionRating
                key={pending.key}
                ready={pending.id !== null}
                saving={savingKey === pending.key}
                onSave={handleRate}
                onSkip={() => setPending(null)}
              />
            )}
            <section aria-label="Session setup" className="panel space-y-6 p-6">
              <div className="space-y-3">
                <Label htmlFor="focus-task" className="section-label block">Task</Label>
                <Select value={taskId} onValueChange={setTaskId}>
                  <SelectTrigger id="focus-task" className="w-full min-w-0">
                    <SelectValue placeholder="Select a task" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No specific task</SelectItem>
                    {taskOptions.map(t => <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-3">
                <Label htmlFor="focus-notes" className="section-label block">Working on</Label>
                <Textarea
                  id="focus-notes"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  maxLength={MAX_NOTES_LENGTH}
                  placeholder="What are you working on?"
                  className="min-h-24 resize-none"
                  rows={3}
                />
              </div>
              <div className="flex items-center gap-3">
                <Checkbox id="focus-auto-break" checked={autoBreak} onCheckedChange={v => setAutoBreak(Boolean(v))} />
                <Label htmlFor="focus-auto-break" className="min-w-0 flex-1 cursor-pointer py-3 font-normal text-muted-foreground">
                  Auto-start break after focus
                </Label>
              </div>
            </section>
          </div>
        )}
      </div>
      {!isRunning && history}
    </div>
  )
}
