"use client"

import { useSyncExternalStore } from "react"
import { listSessions, subscribe } from "@/lib/dataStore"
import type { FocusSession } from "@/lib/dataStore"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { format } from "date-fns"

const EMPTY: FocusSession[] = []

export function FocusHistory() {
  const sessions = useSyncExternalStore(subscribe, listSessions, () => EMPTY)
  const recent = sessions.slice(0, 10)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Sessions</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {recent.map(session => (
            <div key={session.id} className="flex justify-between items-center border-b pb-2">
              <div>
                <div className="font-medium">
                  {format(new Date(session.startTime), "MMM d, h:mm a")}
                  {" - "}
                  {session.durationMinutes}m
                </div>
                <div className="text-xs text-muted-foreground">
                  {session.type} · {session.distractions || 0} distractions
                </div>
              </div>
              <div className="text-xs text-muted-foreground">
                {session.endTime ? "Completed" : "In progress"}
              </div>
            </div>
          ))}
          {recent.length === 0 && (
            <div className="text-center text-muted-foreground py-6">No sessions yet.</div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
