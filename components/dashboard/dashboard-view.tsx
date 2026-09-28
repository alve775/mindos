"use client"

import { format } from "date-fns"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CheckinCard } from "@/components/dashboard/checkin-card"
import { TaskList } from "@/components/dashboard/task-list"
import { Badge } from "@/components/ui/badge"
import Link from "next/link"
import { ArrowRight, Brain, Play, BookOpen, Zap, TrendingUp, Moon } from "lucide-react"
import { useSyncExternalStore } from "react"
import { computeGuestLoad, getSettings, listCheckins, listJournal, listSessions, listTasks, subscribe } from "@/lib/dataStore"
import type { Checkin, FocusSession, Task as GuestTask, JournalEntry } from "@/lib/dataStore"

interface DashboardViewProps {
  user: {
    email?: string | null
    fullName?: string | null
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
  const EMPTY_SESSIONS: FocusSession[] = []
  const guestCheckins = useSyncExternalStore(subscribe, listCheckins, () => EMPTY_CHECKINS)
  const guestTasks = useSyncExternalStore(subscribe, listTasks, () => EMPTY_TASKS)
  const guestSessions = useSyncExternalStore(subscribe, listSessions, () => EMPTY_SESSIONS)
  const guestJournal = useSyncExternalStore(subscribe, listJournal, () => EMPTY_JOURNAL)
  const settings = useSyncExternalStore(subscribe, getSettings, getSettings)

  const today = format(new Date(), "yyyy-MM-dd")
  const todayCheckin = guestCheckins.find(c => c.date === today)
  const guestLoad = computeGuestLoad(today, todayCheckin, guestSessions)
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

  const loadScore = metrics?.load_score ?? guestLoad.load ?? 0
  const loadExplanation = metrics?.explanation || guestLoad.explanation || "Complete a check-in to see your score"

  const getLoadColor = (score: number) => {
    if (score <= 30) return "text-emerald-500"
    if (score <= 60) return "text-amber-500"
    return "text-red-500"
  }

  const getLoadBg = (score: number) => {
    if (score <= 30) return "from-emerald-500/10 to-emerald-500/5"
    if (score <= 60) return "from-amber-500/10 to-amber-500/5"
    return "from-red-500/10 to-red-500/5"
  }

  return (
    <div className="space-y-8">
      {/* Hero Greeting */}
      <div className="animate-fade-in-up">
        <div className="flex flex-col gap-1">
          <h1 className="text-4xl font-bold tracking-tight">
            {getGreeting()},{" "}
            <span className="gradient-text">
              {(guest ? settings.profileName : user.fullName) || user.email?.split("@")[0] || "guest"}
            </span>
          </h1>
          <p className="text-muted-foreground text-lg">
            Here&apos;s your wellness overview for today.
          </p>
        </div>
      </div>

      {/* Stat Cards Row */}
      <div className="grid gap-4 md:grid-cols-4 animate-fade-in-up" style={{ animationDelay: "100ms" }}>
        {/* Cognitive Load */}
        <Card className={`glass card-hover bg-gradient-to-br ${getLoadBg(loadScore)}`}>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Cognitive Load</p>
                <p className={`text-3xl font-bold mt-1 ${getLoadColor(loadScore)}`}>
                  {loadScore}%
                </p>
              </div>
              <div className={`p-3 rounded-xl bg-gradient-to-br ${getLoadBg(loadScore)}`}>
                <Brain className={`w-5 h-5 ${getLoadColor(loadScore)}`} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-2 line-clamp-1">{loadExplanation}</p>
          </CardContent>
        </Card>

        {/* Mood */}
        <Card className="glass card-hover">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Mood</p>
                <p className="text-3xl font-bold mt-1">
                  {checkin?.mood ?? todayCheckin?.mood ?? "—"}
                  <span className="text-base font-normal text-muted-foreground">/10</span>
                </p>
              </div>
              <div className="p-3 rounded-xl bg-primary/10">
                <TrendingUp className="w-5 h-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Energy */}
        <Card className="glass card-hover">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Energy</p>
                <p className="text-3xl font-bold mt-1">
                  {checkin?.energy ?? todayCheckin?.energy ?? "—"}
                  <span className="text-base font-normal text-muted-foreground">/10</span>
                </p>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10">
                <Zap className="w-5 h-5 text-amber-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Sleep */}
        <Card className="glass card-hover">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Sleep</p>
                <p className="text-3xl font-bold mt-1">
                  {checkin?.sleep_hours ?? todayCheckin?.sleepHours ?? "—"}
                  <span className="text-base font-normal text-muted-foreground">hrs</span>
                </p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-500/10">
                <Moon className="w-5 h-5 text-indigo-500" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 animate-fade-in-up" style={{ animationDelay: "200ms" }}>
        {/* Check-in Card */}
        <div className="lg:col-span-2">
          <CheckinCard initialData={checkin} />
        </div>

        {/* Focus Start Card */}
        <Card className="relative overflow-hidden group card-hover">
          <div className="absolute inset-0 bg-gradient-to-br from-primary via-[oklch(0.6_0.2_290)] to-[oklch(0.55_0.2_320)] opacity-90" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,oklch(1_0_0/0.1),transparent_60%)]" />
          <CardHeader className="relative z-10">
            <CardTitle className="text-white text-xl">Ready to Focus?</CardTitle>
            <CardDescription className="text-white/70">
              Start a Pomodoro session to boost your productivity.
            </CardDescription>
          </CardHeader>
          <CardContent className="relative z-10 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center animate-float">
                <Play className="w-6 h-6 text-white ml-0.5" />
              </div>
              <div className="text-white/90 text-sm">
                25 min focus · 5 min break
              </div>
            </div>
            <Link href="/focus?autostart=1">
              <Button
                variant="secondary"
                className="w-full bg-white/20 hover:bg-white/30 text-white border-white/20 backdrop-blur transition-all"
              >
                <Play className="mr-2 h-4 w-4" /> Start Session
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 animate-fade-in-up" style={{ animationDelay: "300ms" }}>
        {/* Top Tasks */}
        <div className="lg:col-span-2">
          <Card className="glass">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Top Tasks</CardTitle>
                <CardDescription>Your high priority items for today.</CardDescription>
              </div>
              <Link href="/tasks">
                <Button variant="ghost" size="sm" className="text-primary hover:text-primary/80">
                  View All <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              <TaskList tasks={guest ? mappedGuestTasks : tasks} />
            </CardContent>
          </Card>
        </div>

        {/* Quick Journal */}
        <Card className="glass card-hover">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-primary/10">
                <BookOpen className="h-4 w-4 text-primary" />
              </div>
              <div>
                <CardTitle>Quick Journal</CardTitle>
                <CardDescription>Capture a thought.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {lastSnippet && (
              <div className="p-3 rounded-xl bg-muted/50 border border-border/50">
                <p className="text-sm text-muted-foreground italic">
                  &ldquo;{lastSnippet}{lastEntry.body.length > 80 ? "…" : ""}&rdquo;
                </p>
              </div>
            )}
            <Link href="/journal?new=1">
              <Button variant="outline" className="w-full group">
                <BookOpen className="mr-2 h-4 w-4 transition-transform group-hover:scale-110" />
                Write Entry
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
