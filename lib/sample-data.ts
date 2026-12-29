// Pure builder for MindOS's 7-day guest demo dataset.
// All dates and timestamps are anchored to the user's local clock and never land in the future.
import { format, subDays } from "date-fns"
import type { Checkin, FocusSession, JournalEntry, Settings, Task } from "@/lib/dataStore"

export type GuestSnapshot = {
  checkins: Checkin[]
  tasks: Task[]
  journal: JournalEntry[]
  focusSessions: FocusSession[]
  settings: Settings
}

function localTimestamp(day: Date, hour: number, minute: number, maxMs: number): Date {
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0)
  return d.getTime() > maxMs ? new Date(maxMs) : d
}

function pastSession(
  id: string,
  day: Date,
  hour: number,
  minute: number,
  durationMinutes: number,
  distractions: number,
  perceivedDifficulty: number,
  perceivedFocus: number,
  maxMs: number,
  taskId?: string,
  notes?: string,
): FocusSession {
  const start = localTimestamp(day, hour, minute, maxMs)
  const end = new Date(Math.min(start.getTime() + durationMinutes * 60_000, maxMs))
  return {
    id,
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    durationMinutes,
    type: "focus",
    distractions,
    perceivedDifficulty,
    perceivedFocus,
    ...(taskId ? { taskId } : {}),
    ...(notes ? { notes } : {}),
  }
}

export function buildSampleData(now: Date = new Date()): GuestSnapshot {
  const nowMs = now.getTime()
  const day = (offset: number) => subDays(now, offset)
  const dayStr = (offset: number) => format(day(offset), "yyyy-MM-dd")
  const dayStartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime()
  const elapsedMinutes = Math.floor((nowMs - dayStartMs) / 60_000)

  // Check-ins: varied week showing sleep debt driving mood/stress down on d-3 and d-2, then recovering.
  const checkins: Checkin[] = [
    { date: dayStr(6), mood: 7, energy: 7, stress: 3, sleepHours: 8.0 },
    { date: dayStr(5), mood: 8, energy: 8, stress: 3, sleepHours: 7.5 },
    { date: dayStr(4), mood: 6, energy: 6, stress: 5, sleepHours: 7.0 },
    { date: dayStr(3), mood: 5, energy: 4, stress: 7, sleepHours: 5.5 },
    { date: dayStr(2), mood: 3, energy: 3, stress: 8, sleepHours: 5.0 },
    { date: dayStr(1), mood: 6, energy: 5, stress: 5, sleepHours: 7.5 },
    { date: dayStr(0), mood: 7, energy: 6, stress: 4, sleepHours: 7.5 },
  ]

  // Tasks: 3 open due today (one of each priority), 1 open due tomorrow, 2 completed within last 3 days.
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const taskCreated = (offset: number, hour: number) =>
    localTimestamp(day(offset), hour, 0, nowMs).toISOString()

  const tasks: Task[] = [
    {
      id: "demo-task-1",
      title: "Draft project outline for the team check-in",
      description: "Keep it to one page covering goals and next milestones.",
      priority: "high",
      dueDate: dayStr(0),
      status: "open",
      estimatedMinutes: 45,
      createdAt: taskCreated(2, 9),
      updatedAt: taskCreated(1, 16),
    },
    {
      id: "demo-task-2",
      title: "Reply to Jamie about lunch next week",
      priority: "med",
      dueDate: dayStr(0),
      status: "open",
      estimatedMinutes: 10,
      createdAt: taskCreated(1, 11),
      updatedAt: taskCreated(1, 11),
    },
    {
      id: "demo-task-3",
      title: "Pick up groceries on the way home",
      description: "Oats, greens, oranges and coffee beans.",
      priority: "low",
      dueDate: dayStr(0),
      status: "open",
      estimatedMinutes: 25,
      createdAt: taskCreated(1, 18),
      updatedAt: taskCreated(1, 18),
    },
    {
      id: "demo-task-4",
      title: "Tidy reading notes from this month",
      priority: "low",
      dueDate: format(tomorrow, "yyyy-MM-dd"),
      status: "open",
      estimatedMinutes: 30,
      createdAt: taskCreated(3, 14),
      updatedAt: taskCreated(3, 14),
    },
    {
      id: "demo-task-5",
      title: "Send updated timeline to the team",
      priority: "high",
      dueDate: dayStr(1),
      status: "done",
      estimatedMinutes: 30,
      createdAt: taskCreated(3, 10),
      updatedAt: taskCreated(1, 14),
    },
    {
      id: "demo-task-6",
      title: "Book routine dental check-up",
      priority: "med",
      dueDate: dayStr(2),
      status: "done",
      estimatedMinutes: 10,
      createdAt: taskCreated(4, 15),
      updatedAt: taskCreated(2, 11),
    },
  ]

  // Rated focus sessions across past 6 days plus clamped today session(s).
  const focusSessions: FocusSession[] = [
    // d-0 (today): clamped so start/end never precede midnight or exceed now.
    ...(elapsedMinutes >= 90
      ? [
          {
            id: "demo-session-today-2",
            startTime: new Date(nowMs - 35 * 60_000).toISOString(),
            endTime: new Date(nowMs - 10 * 60_000).toISOString(),
            durationMinutes: 25,
            type: "focus" as const,
            taskId: "demo-task-1",
            notes: "Finished the first two sections of the outline.",
            distractions: 1,
            perceivedDifficulty: 5,
            perceivedFocus: 8,
          },
          {
            id: "demo-session-today-1",
            startTime: new Date(Math.max(dayStartMs, nowMs - 85 * 60_000)).toISOString(),
            endTime: new Date(Math.max(dayStartMs + 25 * 60_000, nowMs - 60 * 60_000)).toISOString(),
            durationMinutes: 25,
            type: "focus" as const,
            distractions: 1,
            perceivedDifficulty: 5,
            perceivedFocus: 8,
          },
        ]
      : elapsedMinutes >= 35
        ? [
            {
              id: "demo-session-today-1",
              startTime: new Date(nowMs - 35 * 60_000).toISOString(),
              endTime: new Date(nowMs - 10 * 60_000).toISOString(),
              durationMinutes: 25,
              type: "focus" as const,
              taskId: "demo-task-1",
              notes: "Steady start on the project outline.",
              distractions: 1,
              perceivedDifficulty: 5,
              perceivedFocus: 8,
            },
          ]
        : elapsedMinutes >= 5
          ? [
              {
                id: "demo-session-today-1",
                startTime: new Date(dayStartMs).toISOString(),
                endTime: new Date(dayStartMs + Math.min(25, elapsedMinutes) * 60_000).toISOString(),
                durationMinutes: Math.min(25, elapsedMinutes),
                type: "focus" as const,
                distractions: 1,
                perceivedDifficulty: 5,
                perceivedFocus: 8,
              },
            ]
          : []),
    // d-1 (recovery day — light load)
    pastSession("demo-session-d1-1", day(1), 10, 0, 25, 1, 4, 7, nowMs, "demo-task-5", "Wrapped up the timeline."),
    // d-2 (heavy day spike — ~83 load)
    pastSession("demo-session-d2-3", day(2), 15, 0, 45, 2, 9, 4, nowMs, undefined, "Long debugging block."),
    pastSession("demo-session-d2-2", day(2), 13, 0, 50, 3, 8, 5, nowMs),
    pastSession("demo-session-d2-1", day(2), 9, 30, 50, 4, 9, 4, nowMs),
    // d-3 (building load)
    pastSession("demo-session-d3-3", day(3), 15, 30, 35, 3, 7, 5, nowMs),
    pastSession("demo-session-d3-2", day(3), 11, 15, 45, 2, 8, 5, nowMs),
    pastSession("demo-session-d3-1", day(3), 9, 0, 50, 3, 8, 6, nowMs),
    // d-4 (moderate)
    pastSession("demo-session-d4-2", day(4), 14, 0, 30, 2, 6, 6, nowMs),
    pastSession("demo-session-d4-1", day(4), 10, 0, 45, 2, 7, 7, nowMs),
    // d-5 (productive, rested)
    pastSession("demo-session-d5-2", day(5), 13, 30, 25, 0, 5, 7, nowMs),
    pastSession("demo-session-d5-1", day(5), 9, 30, 45, 1, 6, 8, nowMs),
    // d-6 (light session)
    pastSession("demo-session-d6-1", day(6), 11, 0, 25, 1, 4, 8, nowMs),
  ]

  // Journal entries (newest first). The dates move, so the text never names a weekday. Today's timestamp is clamped to [dayStart, now].
  const todayEntryMs = Math.min(nowMs, Math.max(dayStartMs, nowMs - 15 * 60_000))
  const journal: JournalEntry[] = [
    {
      id: "demo-journal-1",
      createdAt: new Date(todayEntryMs).toISOString(),
      title: "A steadier day",
      body: "Slept much better last night and cleared a quiet block to sketch out the project outline. Feeling a little restless sitting indoors, so a short walk sounds good.",
      tags: ["Restless"],
      mood: 7,
    },
    {
      id: "demo-journal-2",
      createdAt: localTimestamp(day(2), 17, 15, nowMs).toISOString(),
      title: "Heavy afternoon, stepped away early",
      body: "Back-to-back sessions on five hours of sleep caught up with me by mid-afternoon. Closed the laptop an hour early and made dinner instead of pushing through.",
      tags: ["Tired", "Overwhelmed"],
      mood: 3,
    },
    {
      id: "demo-journal-3",
      createdAt: localTimestamp(day(4), 19, 10, nowMs).toISOString(),
      title: "Finding a good pace",
      body: "Good focus in the morning, slower after lunch. Keeping tomorrow's list down to two priorities before things stack up.",
      tags: ["work"],
      mood: 6,
    },
    {
      id: "demo-journal-4",
      createdAt: localTimestamp(day(6), 10, 30, nowMs).toISOString(),
      title: "A quiet start",
      body: "Slow coffee, short walk around the park, and one light reading session. Starting out rested makes everything feel more manageable.",
      tags: ["rest"],
      mood: 8,
    },
  ]

  const settings: Settings = {
    profileName: "Alex",
    theme: "light",
    pomodoro: { focus: 25, short: 5, long: 15 },
    weekStart: "monday",
  }

  return { checkins, tasks, journal, focusSessions, settings }
}
