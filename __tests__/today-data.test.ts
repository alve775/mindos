import { describe, expect, it } from "vitest"
import type { Checkin, FocusSession, Task } from "@/lib/dataStore"
import { deriveGuestToday } from "@/components/today/today-data"

const today = "2026-10-02"
const session = (id: string, type: FocusSession["type"], ended: boolean): FocusSession => ({
  id, startTime: `${today}T09:00:00`, endTime: ended ? `${today}T09:25:00` : undefined,
  durationMinutes: 25, type, distractions: 0,
})

describe("guest Today data", () => {
  it("keeps actual completed focus before a check-in while leaving missing ring dimensions empty", () => {
    const data = deriveGuestToday(today, [], [session("focus", "focus", true), session("break", "short", true), session("open", "focus", false)], [])
    expect(data.checkin).toBeNull()
    expect(data.focusMinutes).toBe(25)
    expect(data.week[6].load).not.toBeNull()
    expect(data.week[6].sleep).toBeNull()
    expect(data.week[5].load).toBeNull()
  })

  it("keeps five normal-day task candidates before the hard-day display limit is applied", () => {
    const tasks: Task[] = Array.from({ length: 7 }, (_, i) => ({
      id: `${i}`, title: `Task ${i}`, priority: i === 6 ? "high" : "low", dueDate: today,
      status: "open", createdAt: `${today}T10:00:00`, updatedAt: `${today}T10:00:00`,
    }))
    const data = deriveGuestToday(today, [], [], tasks)
    expect(data.tasks).toHaveLength(7)
    expect(data.tasks[0].id).toBe("6")
    expect(data.tasks.slice(0, 5)).toHaveLength(5)
  })

  it("moves yesterday's check-in and focus out of today's values while retaining history", () => {
    const checkin: Checkin = { date: today, mood: 2, energy: 4, stress: 9, sleepHours: 7 }
    const data = deriveGuestToday("2026-10-03", [checkin], [session("focus", "focus", true)], [])
    expect(data.checkin).toBeNull()
    expect(data.focusMinutes).toBe(0)
    expect(data.streak).toBe(1)
    expect(data.week[6]).toEqual({ date: "2026-10-03", load: null, sleep: null })
    expect(data.week[5].sleep).toBe(7)
    expect(data.week[5].load).not.toBeNull()
  })
})
