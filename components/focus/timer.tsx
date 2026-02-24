"use client"

import { useState, useEffect, useRef, useSyncExternalStore, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { createFocusSession } from "@/app/actions/focus"
import { Pause, Play, RefreshCw } from "lucide-react"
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

  return (
    <div className="space-y-6">
       <Card className="text-center py-10">
           <CardContent className="space-y-6">
                <div className="text-8xl font-bold font-mono tracking-tighter">
                    {formatTime(timeLeft)}
                </div>
                
                <div className="flex flex-wrap justify-center gap-2">
                    <Button variant={sessionType === "focus" ? "default" : "outline"} onClick={() => setType("focus")}>Focus</Button>
                    <Button variant={sessionType === "short" ? "default" : "outline"} onClick={() => setType("short")}>Short break</Button>
                    <Button variant={sessionType === "long" ? "default" : "outline"} onClick={() => setType("long")}>Long break</Button>
                </div>

                <div className="max-w-xs mx-auto space-y-2">
                    <Label className="text-left block">Link to Task (Optional)</Label>
                    <Select value={taskId} onValueChange={setTaskId} disabled={isRunning && startTime !== null}>
                        <SelectTrigger>
                            <SelectValue placeholder="Select a task" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="none">No specific task</SelectItem>
                            {taskOptions.map(t => <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>

                <div className="max-w-md mx-auto space-y-2">
                    <Label className="text-left block">What are you working on?</Label>
                    <Textarea value={notes} onChange={e => setNotes(e.target.value)} />
                </div>

                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Checkbox checked={autoBreak} onCheckedChange={(v) => setAutoBreak(Boolean(v))} />
                    <span>Auto-start break</span>
                </div>

                <div className="flex justify-center gap-4">
                    {!isRunning ? (
                        <Button size="lg" onClick={handleStart} className="w-32">
                           <Play className="mr-2 h-4 w-4" /> Start
                        </Button>
                    ) : (
                        <Button size="lg" variant="secondary" onClick={handlePause} className="w-32">
                            <Pause className="mr-2 h-4 w-4" /> Pause
                        </Button>
                    )}
                    <Button size="lg" variant="outline" onClick={handleReset}>
                        <RefreshCw className="mr-2 h-4 w-4" /> Reset
                    </Button>
                </div>
                
                <Button variant="ghost" size="sm" onClick={handleDistraction}>
                    Distraction ({distractions})
                </Button>

                {completed && (
                  <div className="text-sm font-medium text-green-600">Session completed 🎉</div>
                )}
           </CardContent>
       </Card>
    </div>
  )
}
