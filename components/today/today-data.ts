import { completedFocusSessionsOn, computeGuestLoad, type Checkin, type FocusSession, type Task } from "@/lib/dataStore"
import { buildWeek, checkinStreak, lastNDates } from "@/lib/day-state"

export function deriveGuestToday(today: string, checkins: Checkin[], sessions: FocusSession[], tasks: Task[]) {
  const checkin = checkins.find(c => c.date === today) ?? null
  const completed = completedFocusSessionsOn(today, sessions)
  const loadByDate = Object.fromEntries(lastNDates(today, 7).flatMap(date => {
    const dayCheckin = checkins.find(c => c.date === date)
    const hasData = !!dayCheckin || completedFocusSessionsOn(date, sessions).length > 0
    return hasData ? [[date, computeGuestLoad(date, dayCheckin, sessions).load]] : []
  }))
  const sleepByDate = Object.fromEntries(checkins.filter(c => c.sleepHours != null).map(c => [c.date, Number(c.sleepHours)]))
  const priority = (p: Task["priority"]) => p === "high" ? 1 : p === "med" ? 2 : 3

  return {
    checkin,
    load: checkin || completed.length ? computeGuestLoad(today, checkin ?? undefined, sessions) : null,
    focusMinutes: completed.reduce((sum, session) => sum + (session.durationMinutes || 0), 0),
    week: buildWeek(today, loadByDate, sleepByDate),
    streak: checkinStreak(checkins.map(c => c.date), today),
    tasks: tasks.filter(t => t.status === "open" && t.dueDate && t.dueDate <= today)
      .sort((a, b) => priority(a.priority) - priority(b.priority) || (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))
      .map(t => ({ id: t.id, title: t.title, status: "todo" as const, priority: priority(t.priority), category: null })),
  }
}
