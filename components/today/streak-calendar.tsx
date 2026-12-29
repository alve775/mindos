"use client"

import { parseISO, subDays, format, startOfWeek, addDays } from "date-fns"

export interface StreakDay {
  date: string
  checkedIn: boolean
}

interface StreakCalendarProps {
  /** ISO date strings where a check-in exists. */
  checkinDates: string[]
  /** Today in YYYY-MM-DD format (local tz). */
  today: string
  /** Number of full weeks to show (default 12). */
  weeks?: number
}

// One per row, Monday first, like the weeks below
const DAY_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""] as const

/**
 * A compact contribution-style grid showing daily check-in consistency.
 * Columns = weeks (oldest left, newest right). Rows = days of the week (Mon top).
 */
export function StreakCalendar({ checkinDates, today, weeks = 12 }: StreakCalendarProps) {
  const todayDate = parseISO(today)
  const dateSet = new Set(checkinDates)

  // Build a grid of weeks × 7 days.
  // The rightmost column ends on the current week.
  const endOfGrid = todayDate
  const startSunday = startOfWeek(subDays(endOfGrid, (weeks - 1) * 7), { weekStartsOn: 1 })

  const columns: { date: Date; iso: string; checkedIn: boolean; future: boolean }[][] = []

  let cursor = startSunday
  for (let w = 0; w < weeks; w++) {
    const col: typeof columns[number] = []
    for (let d = 0; d < 7; d++) {
      const iso = format(cursor, "yyyy-MM-dd")
      col.push({
        date: cursor,
        iso,
        checkedIn: dateSet.has(iso),
        future: cursor > todayDate,
      })
      cursor = addDays(cursor, 1)
    }
    columns.push(col)
  }

  // The squares shrink to fit narrow cards, so the current week is never cut off.
  return (
    <div
      className="mt-3 grid grid-flow-col grid-rows-7 justify-start gap-[3px]"
      style={{ gridTemplateColumns: `auto repeat(${weeks}, minmax(0, 14px))` }}
      role="img"
      aria-label="Check-in streak calendar"
    >
      {DAY_LABELS.map((label, i) => (
        // No height of its own, so the squares alone set the row height
        <div key={i} className="flex h-0 items-center self-center pr-1.5 text-[11px] text-[var(--text-3)]">
          {label}
        </div>
      ))}
      {columns.flat().map(day => day.future ? (
        <div key={day.iso} className="aspect-square w-full" />
      ) : (
        <div
          key={day.iso}
          title={`${format(day.date, "MMM d")}${day.checkedIn ? " ✓" : ""}`}
          className="aspect-square w-full rounded-[3px] transition-colors"
          style={{ background: day.checkedIn ? "var(--calm)" : "var(--muted)", opacity: day.checkedIn ? 1 : 0.5 }}
        />
      ))}
    </div>
  )
}
