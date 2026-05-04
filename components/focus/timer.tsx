"use client"

import { useState, useEffect, useRef, useSyncExternalStore, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { createFocusSession } from "@/app/actions/focus"
import { Pause, Play, RefreshCw, AlertCircle, Zap } from "lucide-react"
import { deleteSessionLocal, getSettings, incrementDistractionLocal, listTasks, startSessionLocal, subscribe, completeSessionLocal } from "@/lib/dataStore"
import type { Task as GuestTask } from "@/lib/dataStore"

type FocusTask = {
  id: string
  title: string
}

type SessionType = "focus" | "short" | "long"

export function FocusTimer({ tasks, autoStart }: { tasks: FocusTask[]; autoStart?: boolean }) {
  const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  const settings = useSyncExternalStore(subscribe, getSettings, getSettings)
  const EMPTY_TASKS: GuestTask[] = []
  const guestTasks = useSyncExternalStore(subscribe, listTasks, () => EMPTY_TASKS)
  const taskOptions = guest ? guestTasks.map(t => ({ id: t.id, title: t.title })) : tasks

  const [sessionType, setSessionType] = useState<SessionType>("focus")
  const baseMinutes = settings.pomodoro?.focus ?? 25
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

  const timerRef = useRef<NodeJS.Timeout | null>(null)

  const handleStart = useCallback(() => {
    if (isRunning) return
    setCompleted(false)
    const now = new Date()
    setIsRunning(true)
    setStartTime(now)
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
  }, [isRunning, guest, durationMinutes, sessionType, taskId, notes])

  useEffect(() => {
    if (!isRunning) return

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current)
          setIsRunning(false)
          setCompleted(true)
          const endTime = new Date().toISOString()
          if (guest && sessionId) {
            completeSessionLocal(sessionId, endTime)
          } else if (!guest && startTime) {
            const actualMinutes = Math.round((durationMinutes * 60 - prev) / 60)
            createFocusSession({
              task_id: taskId === "none" ? null : taskId,
              start_time: startTime.toISOString(),
              end_time: endTime,
              planned_minutes: durationMinutes,
              actual_minutes: Math.max(1, actualMinutes),
              distraction_count: distractions,
              perceived_difficulty: 5,
              perceived_focus: 5,
              break_count: 0,
              notes,
            })
          }
          if (autoBreak && sessionType === "focus") {
            const nextMinutes = settings.pomodoro?.short ?? 5
            setSessionType("short")
            setDurationMinutes(nextMinutes)
            setTimeLeft(nextMinutes * 60)
            setIsRunning(true)
            setStartTime(new Date())
            setDistractions(0)
            setCompleted(false)
            if (guest) {
              const created = startSessionLocal({
                startTime: new Date().toISOString(),
                durationMinutes: nextMinutes,
                type: "short",
                taskId: taskId === "none" ? undefined : taskId,
                notes,
              })
              setSessionId(created.id)
            }
          }
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [isRunning, guest, sessionId, startTime, durationMinutes, taskId, notes, distractions, autoBreak, sessionType, settings])


  function formatTime(seconds: number) {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  function setType(type: SessionType) {
    const minutes =
      type === "focus"
        ? settings.pomodoro?.focus ?? 25
        : type === "short"
          ? settings.pomodoro?.short ?? 5
          : settings.pomodoro?.long ?? 15
    setSessionType(type)
    setDurationMinutes(minutes)
    setTimeLeft(minutes * 60)
    setIsRunning(false)
    setStartTime(null)
    setDistractions(0)
    setCompleted(false)
    if (sessionId) {
      deleteSessionLocal(sessionId)
      setSessionId(null)
    }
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
    if (sessionId) {
      deleteSessionLocal(sessionId)
      setSessionId(null)
    }
  }

  function handleDistraction() {
    setDistractions(d => d + 1)
    if (guest && sessionId) incrementDistractionLocal(sessionId)
  }

  // Calculate progress for the ring
  const totalSeconds = durationMinutes * 60
  const progress = ((totalSeconds - timeLeft) / totalSeconds) * 100
  const circumference = 2 * Math.PI * 140 // radius = 140
  const strokeDashoffset = circumference - (progress / 100) * circumference

  const sessionTypeConfig = {
    focus: { label: "Focus", color: "from-primary to-[oklch(0.6_0.2_290)]" },
    short: { label: "Short Break", color: "from-emerald-500 to-teal-500" },
    long: { label: "Long Break", color: "from-indigo-500 to-violet-500" },
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <Card className="glass overflow-hidden">
        <CardContent className="pt-10 pb-10 space-y-8">
          {/* Timer Ring */}
          <div className="relative w-72 h-72 mx-auto">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 300 300">
              {/* Background circle */}
              <circle
                cx="150" cy="150" r="140"
                fill="none"
                stroke="currentColor"
                className="text-muted/30"
                strokeWidth="6"
              />
              {/* Progress circle */}
              <circle
                cx="150" cy="150" r="140"
                fill="none"
                stroke="url(#timerGradient)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-1000 ease-linear"
              />
              <defs>
                <linearGradient id="timerGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="oklch(0.55 0.24 270)" />
                  <stop offset="100%" stopColor="oklch(0.6 0.2 320)" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`text-6xl font-bold font-mono tracking-tighter ${isRunning ? 'animate-pulse-glow rounded-full' : ''}`}>
                {formatTime(timeLeft)}
              </span>
              <span className="text-sm text-muted-foreground mt-1 font-medium">
                {sessionTypeConfig[sessionType].label}
              </span>
            </div>
          </div>
                 
          {/* Session Type Tabs */}
          <div className="flex justify-center">
            <div className="inline-flex rounded-xl bg-muted/50 p-1 gap-1">
              {(["focus", "short", "long"] as SessionType[]).map((type) => (
                <button
                  key={type}
                  onClick={() => setType(type)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                    sessionType === type
                      ? "bg-background shadow-sm text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {type === "focus" ? "Focus" : type === "short" ? "Short Break" : "Long Break"}
                </button>
              ))}
            </div>
          </div>

          {/* Task + Notes */}
          <div className="max-w-sm mx-auto space-y-4">
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Link to Task</Label>
              <Select value={taskId} onValueChange={setTaskId} disabled={isRunning && startTime !== null}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Select a task" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No specific task</SelectItem>
                  {taskOptions.map(t => <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">What are you working on?</Label>
              <Textarea value={notes} onChange={e => setNotes(e.target.value)} className="rounded-xl resize-none" rows={2} />
            </div>

            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox checked={autoBreak} onCheckedChange={(v) => setAutoBreak(Boolean(v))} />
              <span>Auto-start break after focus</span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-center gap-3">
            {!isRunning ? (
              <Button
                size="lg"
                onClick={handleStart}
                className="w-36 rounded-xl bg-gradient-to-r from-primary to-[oklch(0.6_0.2_320)] hover:opacity-90 transition-opacity shadow-md"
              >
                <Play className="mr-2 h-5 w-5" /> Start
              </Button>
            ) : (
              <Button
                size="lg"
                variant="secondary"
                onClick={handlePause}
                className="w-36 rounded-xl"
              >
                <Pause className="mr-2 h-5 w-5" /> Pause
              </Button>
            )}
            <Button size="lg" variant="outline" onClick={handleReset} className="rounded-xl">
              <RefreshCw className="mr-2 h-4 w-4" /> Reset
            </Button>
          </div>
                 
          {/* Distraction Counter */}
          <div className="flex items-center justify-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDistraction}
              className="rounded-xl text-muted-foreground hover:text-foreground"
            >
              <AlertCircle className="mr-1.5 h-4 w-4" />
              Distraction ({distractions})
            </Button>
          </div>

          {/* Completed State */}
          {completed && (
            <div className="flex items-center justify-center gap-2 animate-fade-in-up">
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <Zap className="h-4 w-4 text-emerald-500" />
                <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400">Session completed!</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
