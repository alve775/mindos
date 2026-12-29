// Pure helpers behind the Dusk design: which sky to show, whether today is a hard day, and the
// numbers for Today's rings and 7-day charts. No I/O, so the server, the client and tests share them.
import { format, parseISO, subDays } from "date-fns"

export type SkyPhase = "morning" | "afternoon" | "evening" | "night"

// Local hour each phase starts at. Morning and afternoon are light, evening and night dark.
export const PHASE_STARTS = { morning: 5, afternoon: 12, evening: 17, night: 21 } as const

export function getSkyPhase(hour: number): SkyPhase {
  if (hour >= PHASE_STARTS.night || hour < PHASE_STARTS.morning) return "night"
  if (hour >= PHASE_STARTS.evening) return "evening"
  if (hour >= PHASE_STARTS.afternoon) return "afternoon"
  return "morning"
}

export function isDarkPhase(phase: SkyPhase) {
  return phase === "evening" || phase === "night"
}

// A partial check-in stays ordinary until the mood, stress and sleep answers are present.
export function isHardDay(c: { mood?: number | null; stress?: number | null; sleepHours?: number | null } | null | undefined) {
  if (!c) return false
  const validScale = (n: number | null | undefined): n is number =>
    n != null && Number.isInteger(n) && n >= 1 && n <= 10
  if (!validScale(c.mood) || !validScale(c.stress) || c.sleepHours == null ||
    !Number.isFinite(c.sleepHours) || c.sleepHours < 0 || c.sleepHours > 24) return false
  return c.mood <= 3 || c.stress >= 8
}

export function loadWord(score: number): "Light" | "Steady" | "Heavy" {
  if (score <= 30) return "Light"
  if (score <= 60) return "Steady"
  return "Heavy"
}

export function lastNDates(today: string, n: number): string[] {
  const end = parseISO(today)
  return Array.from({ length: n }, (_, i) => format(subDays(end, n - 1 - i), "yyyy-MM-dd"))
}

// Consecutive check-in days, counted back from today (or from yesterday while today is still open).
export function checkinStreak(dates: string[], today: string, maxDays = 60) {
  const have = new Set(dates)
  const end = parseISO(today)
  const start = have.has(today) ? 0 : 1
  let streak = 0
  for (let i = start; i < start + maxDays; i++) {
    if (!have.has(format(subDays(end, i), "yyyy-MM-dd"))) break
    streak++
  }
  return streak
}

export const FOCUS_GOAL_MINUTES = 120
const SLEEP_GOAL_HOURS = 8

const cap = (n: number) => Math.min(Math.max(n, 0), 1)

// Each ring as 0–1. Calm and sleep are null without a check-in, so the ring shows an empty track.
export function ringFractions(i: { focusMinutes: number; stress?: number | null; sleepHours?: number | null }) {
  return {
    focus: cap(i.focusMinutes / FOCUS_GOAL_MINUTES),
    calm: i.stress == null ? null : cap((10 - i.stress) / 10),
    sleep: i.sleepHours == null ? null : cap(i.sleepHours / SLEEP_GOAL_HOURS),
  }
}

export type WeekPoint = { date: string; load: number | null; sleep: number | null }

// The last 7 days, oldest first. A day with no data stays null so charts show a gap instead of a 0.
export function buildWeek(today: string, load: Record<string, number>, sleep: Record<string, number>): WeekPoint[] {
  return lastNDates(today, 7).map(date => ({
    date,
    load: date in load ? load[date] : null,
    sleep: date in sleep ? sleep[date] : null,
  }))
}

// `?minutes=` on the Focus page: whole minutes 1–120, anything else means "use the normal duration".
export function parseMinutesOverride(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null
  const n = Number(raw)
  return n >= 1 && n <= 120 ? n : null
}
