"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CheckinCard } from "@/components/dashboard/checkin-card"
import { TaskList } from "@/components/dashboard/task-list"
import { Badge } from "@/components/ui/badge"
import Link from "next/link"
import { ArrowRight, Brain, Play } from "lucide-react"
import { useSyncExternalStore } from "react"
import { computeCognitiveLoadSimple, getSettings, listCheckins, listJournal, listTasks, subscribe } from "@/lib/dataStore"
import type { Checkin, Task as GuestTask, JournalEntry } from "@/lib/dataStore"

interface DashboardViewProps {
  user: {
    email?: string | null
  }
  checkin: {
    mood?: number | null
    stress?: number | null
    energy?: number | null
    sleep_hours?: number | null
  } | null
  tasks: Array<{
    id: string
    title: string
    status: "todo" | "doing" | "done"
    priority: number
    category?: string | null
  }>
  metrics: {
    load_score?: number | null
    explanation?: string | null
  } | null
}

export function DashboardView({ user, checkin, tasks, metrics }: DashboardViewProps) {
  const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  const EMPTY_CHECKINS: Checkin[] = []
  const EMPTY_TASKS: GuestTask[] = []
  const EMPTY_JOURNAL: JournalEntry[] = []
  const guestCheckins = useSyncExternalStore(subscribe, listCheckins, () => EMPTY_CHECKINS)
  const guestTasks = useSyncExternalStore(subscribe, listTasks, () => EMPTY_TASKS)
  const guestJournal = useSyncExternalStore(subscribe, listJournal, () => EMPTY_JOURNAL)
  const settings = useSyncExternalStore(subscribe, getSettings, getSettings)

  const today = new Date().toISOString().slice(0, 10)
  const todayCheckin = guestCheckins.find(c => c.date === today)
  const guestLoad = computeCognitiveLoadSimple(todayCheckin)
  const prio = (p: "low" | "med" | "high") => (p === "high" ? 1 : p === "med" ? 2 : 3)
  const mappedGuestTasks = guestTasks
    .filter(t => t.status === "open" && t.dueDate && t.dueDate <= today)
    .sort((a, b) => {
      const d = prio(a.priority) - prio(b.priority)
      if (d !== 0) return d
      return (a.dueDate || "").localeCompare(b.dueDate || "")
    })
    .slice(0, 3)
    .map(t => ({
    id: t.id,
    title: t.title,
    status: t.status === "done" ? ("done" as const) : ("todo" as const),
    priority: t.priority === "high" ? 1 : t.priority === "med" ? 2 : 3,
    category: null as string | null
  }))
  const lastEntry = guestJournal[0]
  const lastSnippet = lastEntry?.body?.slice(0, 80)
  const getGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return "Good morning"
    if (hour < 18) return "Good afternoon"
    return "Good evening"
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-violet-500 bg-clip-text text-transparent">
          {getGreeting()}, {settings.profileName || user.email?.split("@")[0] || "guest"}
        </h1>
        <p className="text-muted-foreground">
          Here’s your overview for today.
        </p>
      </div>

      {/* Metrics Badge */}
      <div className="flex items-center gap-2">
        <Badge variant={((metrics?.load_score ?? guestLoad.load ?? 0) > 70) ? "destructive" : "secondary"} className="text-sm px-3 py-1">
          <Brain className="w-4 h-4 mr-2" />
          Cognitive Load: {metrics?.load_score ?? guestLoad.load ?? 0}%
        </Badge>
        <span className="text-sm text-muted-foreground">
          {metrics?.explanation || guestLoad.explanation || "No data yet"}
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Check-in Card */}
        <div className="col-span-1 md:col-span-2 lg:col-span-2">
          <CheckinCard initialData={checkin} />
        </div>

        {/* Focus Start Card */}
        <Card className="bg-primary text-primary-foreground">
          <CardHeader>
            <CardTitle>Ready to Focus?</CardTitle>
            <CardDescription className="text-primary-foreground/80">
              Start a Pomodoro session to track your work.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/focus?autostart=1">
              <Button variant="secondary" className="w-full">
                <Play className="mr-2 h-4 w-4" /> Start Session
              </Button>
            </Link>
          </CardContent>
        </Card>

        {/* Top Tasks */}
        <div className="col-span-1 md:col-span-2 lg:col-span-2">
           <Card>
            <CardHeader className="flex flex-row items-center justify-between">
                <div>
                    <CardTitle>Top Tasks</CardTitle>
                    <CardDescription>Your high priority items.</CardDescription>
                </div>
                <Link href="/tasks">
                    <Button variant="ghost" size="sm">
                        View All <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                </Link>
            </CardHeader>
            <CardContent>
                <TaskList tasks={guest ? mappedGuestTasks : tasks} />
            </CardContent>
           </Card>
        </div>

        {/* Quick Journal */}
        <Card>
            <CardHeader>
                <CardTitle>Quick Journal</CardTitle>
                <CardDescription>Capture a thought.</CardDescription>
            </CardHeader>
            <CardContent>
                {lastSnippet && (
                  <p className="text-sm text-muted-foreground mb-3">
                    {lastSnippet}{lastEntry.body.length > 80 ? "…" : ""}
                  </p>
                )}
                 <Link href="/journal?new=1">
                    <Button variant="outline" className="w-full">
                        Write Entry
                    </Button>
                </Link>
            </CardContent>
        </Card>
      </div>
    </div>
  )
}
