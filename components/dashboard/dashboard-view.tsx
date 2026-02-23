"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CheckinCard } from "@/components/dashboard/checkin-card"
import { TaskList } from "@/components/dashboard/task-list"
import { Badge } from "@/components/ui/badge"
import Link from "next/link"
import { ArrowRight, Brain, Play } from "lucide-react"

interface DashboardViewProps {
  user: any
  checkin: any
  tasks: any[]
  metrics: any
}

export function DashboardView({ user, checkin, tasks, metrics }: DashboardViewProps) {
  const getGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return "Good morning"
    if (hour < 18) return "Good afternoon"
    return "Good evening"
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">
          {getGreeting()}, {user.email?.split("@")[0]}
        </h1>
        <p className="text-muted-foreground">
          Here's your overview for today.
        </p>
      </div>

      {/* Metrics Badge */}
      <div className="flex items-center gap-2">
        <Badge variant={metrics?.load_score > 70 ? "destructive" : "secondary"} className="text-sm px-3 py-1">
          <Brain className="w-4 h-4 mr-2" />
          Cognitive Load: {metrics?.load_score ?? 0}%
        </Badge>
        <span className="text-sm text-muted-foreground">
          {metrics?.explanation || "No data yet"}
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
            <Link href="/focus">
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
                <TaskList tasks={tasks} />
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
                 <Link href="/journal">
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
