"use client"

import { useSyncExternalStore } from "react"
import { listSessions, subscribe } from "@/lib/dataStore"
import type { FocusSession } from "@/lib/dataStore"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { format } from "date-fns"
import { Clock, Zap, Timer } from "lucide-react"

const EMPTY: FocusSession[] = []

export function FocusHistory() {
  const sessions = useSyncExternalStore(subscribe, listSessions, () => EMPTY)
  const recent = sessions.slice(0, 10)

  return (
    <Card className="glass">
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-primary/10">
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <CardTitle>Recent Sessions</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {recent.map(session => (
            <div
              key={session.id}
              className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted/50 transition-colors"
            >
              <div className={`p-2 rounded-lg ${
                session.type === "focus"
                  ? "bg-primary/10"
                  : session.type === "short"
                    ? "bg-emerald-500/10"
                    : "bg-indigo-500/10"
              }`}>
                <Timer className={`h-4 w-4 ${
                  session.type === "focus"
                    ? "text-primary"
                    : session.type === "short"
                      ? "text-emerald-500"
                      : "text-indigo-500"
                }`} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">
                    {format(new Date(session.startTime), "MMM d, h:mm a")}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                    {session.durationMinutes}m
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-muted-foreground capitalize">{session.type}</span>
                  {(session.distractions ?? 0) > 0 && (
                    <span className="text-xs text-amber-500">{session.distractions} distractions</span>
                  )}
                </div>
              </div>
              <div className={`text-xs px-2 py-1 rounded-lg ${
                session.endTime
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
              }`}>
                {session.endTime ? "Done" : "Active"}
              </div>
            </div>
          ))}
          {recent.length === 0 && (
            <div className="flex flex-col items-center justify-center py-10">
              <div className="w-12 h-12 rounded-2xl bg-muted/50 flex items-center justify-center mb-3">
                <Zap className="w-6 h-6 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground">No sessions yet.</p>
              <p className="text-xs text-muted-foreground/70 mt-1">Start a focus session to see history.</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
