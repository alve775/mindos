"use client"

import { format } from "date-fns"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, BarChart, Bar, AreaChart, Area } from "recharts"
import { useMemo, useSyncExternalStore } from "react"
import { completedFocusSessionsOn, computeGuestLoad, listCheckins, listSessions, listTasks, subscribe } from "@/lib/dataStore"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import type { Checkin, FocusSession, Task } from "@/lib/dataStore"
import { BarChart3, Brain, CheckCircle2, Clock, Flame, Moon, TrendingUp, Zap } from "lucide-react"

type InsightsDataPoint = {
  date: string
  mood?: number | null
  stress?: number | null
  sleep_hours?: number | null
  energy?: number | null
  load_score?: number | null
  total_focus_minutes?: number | null
}

interface InsightsViewProps {
  data: InsightsDataPoint[]
  guestMode?: boolean
}

const EMPTY_CHECKINS: Checkin[] = []
const EMPTY_SESSIONS: FocusSession[] = []
const EMPTY_TASKS: Task[] = []

export function InsightsView({ data, guestMode }: InsightsViewProps) {
  const guestCheckins = useSyncExternalStore(subscribe, listCheckins, () => EMPTY_CHECKINS)
  const guestSessions = useSyncExternalStore(subscribe, listSessions, () => EMPTY_SESSIONS)
  const guestTasks = useSyncExternalStore(subscribe, listTasks, () => EMPTY_TASKS)

  const last7Days = useMemo(() => {
    const days: string[] = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      days.push(format(d, "yyyy-MM-dd"))
    }
    return days
  }, [])

  const guestData = useMemo(() => {
    if (!guestMode) return data
    return last7Days.map(date => {
      const checkin = guestCheckins.find(c => c.date === date)
      // Same sessions the load score counts, so the chart and score agree
      const focusMinutes = completedFocusSessionsOn(date, guestSessions)
        .reduce((sum, s) => sum + (s.durationMinutes || 0), 0)
      const load = computeGuestLoad(date, checkin, guestSessions)
      return {
        date,
        mood: checkin?.mood ?? null,
        stress: checkin?.stress ?? null,
        sleep_hours: checkin?.sleepHours ?? null,
        energy: checkin?.energy ?? null,
        load_score: load.load,
        total_focus_minutes: focusMinutes,
      }
    })
  }, [guestMode, data, last7Days, guestCheckins, guestSessions])

  const hasData = guestData.some(d => d.mood || d.stress || d.sleep_hours || d.total_focus_minutes)
  const completedThisWeek = guestTasks.filter(t => t.status === "done" && t.updatedAt >= last7Days[0]).length
  const avgFocus = guestSessions.length
    ? Math.round(guestSessions.reduce((s, c) => s + c.durationMinutes, 0) / guestSessions.length)
    : 0
  const sleepAvg = guestCheckins.length
    ? Math.round(guestCheckins.reduce((s, c) => s + c.sleepHours, 0) / guestCheckins.length)
    : 0

  if (!guestData || guestData.length === 0 || (!hasData && guestMode)) {
      return (
          <div className="flex flex-col items-center justify-center py-24 animate-fade-in-up">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4 animate-float">
              <BarChart3 className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-xl font-semibold">Not enough data yet</h2>
            <p className="text-muted-foreground mt-1 text-center max-w-md">
              Keep checking in and tracking focus sessions to unlock your personal insights.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <Link href="/dashboard">
                <Button variant="outline" className="rounded-xl">Do a daily check-in</Button>
              </Link>
              <Link href="/focus?autostart=1">
                <Button className="rounded-xl bg-gradient-to-r from-primary to-[oklch(0.6_0.2_320)] hover:opacity-90">Start a session</Button>
              </Link>
            </div>
          </div>
      )
  }

  const chartColors = {
    mood: "oklch(0.55 0.24 270)",
    stress: "oklch(0.6 0.2 320)",
    sleep: "oklch(0.5 0.2 270)",
    load: "oklch(0.65 0.18 30)",
    focus: "oklch(0.55 0.2 150)",
    energy: "oklch(0.6 0.2 80)",
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto animate-fade-in-up">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Insights</h1>
        <p className="text-muted-foreground mt-1">Discover patterns in your wellness data.</p>
      </div>

      {/* Summary Cards */}
      {guestMode && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="glass card-hover">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Tasks Completed</p>
                  <p className="text-3xl font-bold mt-1">{completedThisWeek}</p>
                  <p className="text-xs text-muted-foreground mt-1">this week</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-500/10">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="glass card-hover">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Avg Focus Session</p>
                  <p className="text-3xl font-bold mt-1">
                    {avgFocus}
                    <span className="text-base font-normal text-muted-foreground ml-1">min</span>
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-primary/10">
                  <Clock className="w-5 h-5 text-primary" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="glass card-hover">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Sleep Average</p>
                  <p className="text-3xl font-bold mt-1">
                    {sleepAvg}
                    <span className="text-base font-normal text-muted-foreground ml-1">hrs</span>
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-500/10">
                  <Moon className="w-5 h-5 text-indigo-500" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Mood & Stress */}
          <Card className="glass card-hover">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <TrendingUp className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Mood & Stress</CardTitle>
                    <CardDescription>Trends over time</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={guestData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.5 0 0 / 0.1)" />
                          <XAxis dataKey="date" tickFormatter={val => val.slice(5)} tick={{ fontSize: 12 }} />
                          <YAxis domain={[0, 10]} tick={{ fontSize: 12 }} />
                          <Tooltip
                            contentStyle={{
                              borderRadius: "12px",
                              border: "1px solid oklch(0.5 0 0 / 0.1)",
                              boxShadow: "0 4px 12px oklch(0 0 0 / 0.08)",
                            }}
                          />
                          <Legend />
                          <Line type="monotone" dataKey="mood" stroke={chartColors.mood} strokeWidth={2.5} dot={{ r: 3 }} />
                          <Line type="monotone" dataKey="stress" stroke={chartColors.stress} strokeWidth={2.5} dot={{ r: 3 }} />
                      </LineChart>
                  </ResponsiveContainer>
              </CardContent>
          </Card>

          {/* Sleep */}
          <Card className="glass card-hover">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-indigo-500/10">
                    <Moon className="h-4 w-4 text-indigo-500" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Sleep Hours</CardTitle>
                    <CardDescription>Rest patterns</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={guestData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.5 0 0 / 0.1)" />
                          <XAxis dataKey="date" tickFormatter={val => val.slice(5)} tick={{ fontSize: 12 }} />
                          <YAxis domain={[0, 12]} tick={{ fontSize: 12 }} />
                          <Tooltip
                            contentStyle={{
                              borderRadius: "12px",
                              border: "1px solid oklch(0.5 0 0 / 0.1)",
                            }}
                          />
                          <Bar dataKey="sleep_hours" fill={chartColors.sleep} radius={[6, 6, 0, 0]} />
                      </BarChart>
                  </ResponsiveContainer>
              </CardContent>
          </Card>

          {/* Cognitive Load */}
          <Card className="glass card-hover">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-amber-500/10">
                    <Brain className="h-4 w-4 text-amber-500" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Cognitive Load</CardTitle>
                    <CardDescription>Daily calculated load (0-100)</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={guestData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.5 0 0 / 0.1)" />
                          <XAxis dataKey="date" tickFormatter={val => val.slice(5)} tick={{ fontSize: 12 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                          <Tooltip
                            contentStyle={{
                              borderRadius: "12px",
                              border: "1px solid oklch(0.5 0 0 / 0.1)",
                            }}
                          />
                          <Area type="monotone" dataKey="load_score" stroke={chartColors.load} fill={chartColors.load} fillOpacity={0.15} strokeWidth={2.5} />
                      </AreaChart>
                  </ResponsiveContainer>
              </CardContent>
          </Card>

          {/* Focus Minutes */}
          <Card className="glass card-hover">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-emerald-500/10">
                    <Zap className="h-4 w-4 text-emerald-500" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Focus Time</CardTitle>
                    <CardDescription>Minutes spent focusing</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={guestData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.5 0 0 / 0.1)" />
                          <XAxis dataKey="date" tickFormatter={val => val.slice(5)} tick={{ fontSize: 12 }} />
                          <YAxis tick={{ fontSize: 12 }} />
                          <Tooltip
                            contentStyle={{
                              borderRadius: "12px",
                              border: "1px solid oklch(0.5 0 0 / 0.1)",
                            }}
                          />
                          <Bar dataKey="total_focus_minutes" fill={chartColors.focus} radius={[6, 6, 0, 0]} />
                      </BarChart>
                  </ResponsiveContainer>
              </CardContent>
          </Card>
      </div>

      {/* Correlation View: Mood vs Load */}
      <Card className="glass card-hover">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-primary/10">
                <TrendingUp className="h-4 w-4 text-primary" />
              </div>
              <div>
                <CardTitle className="text-base">Mood vs Cognitive Load</CardTitle>
                <CardDescription>See how your mental load affects your mood.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={guestData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.5 0 0 / 0.1)" />
                    <XAxis dataKey="date" tickFormatter={val => val.slice(5)} tick={{ fontSize: 12 }} />
                    <YAxis yAxisId="left" domain={[0, 10]} tick={{ fontSize: 12 }} />
                    <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid oklch(0.5 0 0 / 0.1)",
                      }}
                    />
                    <Legend />
                    <Line yAxisId="left" type="monotone" dataKey="mood" stroke={chartColors.mood} name="Mood (0-10)" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line yAxisId="right" type="monotone" dataKey="load_score" stroke={chartColors.load} name="Load (0-100)" strokeWidth={2.5} strokeDasharray="5 5" dot={{ r: 3 }} />
                </LineChart>
            </ResponsiveContainer>
          </CardContent>
      </Card>
      
      {/* Load Heatmap */}
      <Card className="glass">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-amber-500/10">
                <Flame className="h-4 w-4 text-amber-500" />
              </div>
              <div>
                <CardTitle className="text-base">Load Heatmap</CardTitle>
                <CardDescription>Daily intensity at a glance</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
              <div className="flex flex-wrap gap-2">
                  {guestData.map(day => {
                      const load = day.load_score || 0
                      let bgClass = "bg-muted/30"
                      if (load > 0) bgClass = "bg-emerald-500/20 border border-emerald-500/10"
                      if (load > 40) bgClass = "bg-amber-500/20 border border-amber-500/10"
                      if (load > 70) bgClass = "bg-red-500/20 border border-red-500/10"
                      
                      return (
                          <div
                            key={day.date}
                            className={`w-10 h-10 rounded-xl flex items-center justify-center text-[11px] font-medium transition-transform hover:scale-110 cursor-default ${bgClass}`}
                            title={`${day.date}: ${load}%`}
                          >
                              {day.date.slice(8)}
                          </div>
                      )
                  })}
              </div>
              <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-emerald-500/20" />
                  <span>Low</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-amber-500/20" />
                  <span>Medium</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-red-500/20" />
                  <span>High</span>
                </div>
              </div>
          </CardContent>
      </Card>
    </div>
  )
}
