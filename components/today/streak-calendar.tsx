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

const DAY_LABELS = ["", "Mon", "", "Wed", "", "Fri", ""] as const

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

  return (
    <div className="mt-3 flex gap-[3px] overflow-x-auto" role="img" aria-label="Check-in streak calendar">
      {/* Day-of-week labels */}
      <div className="flex shrink-0 flex-col gap-[3px] pr-1.5 text-[11px] text-[var(--text-3)]">
        {DAY_LABELS.map((label, i) => (
          <div key={i} className="flex h-[14px] items-center leading-none">
            {label}
          </div>
        ))}
      </div>

      {/* Weeks */}
      {columns.map((week, wi) => (
        <div key={wi} className="flex flex-col gap-[3px]">
          {week.map((day) => {
            if (day.future) {
              return (
                <div
                  key={day.iso}
                  className="size-[14px] rounded-[3px]"
                  style={{ background: "transparent" }}
                />
              )
            }
            return (
              <div
                key={day.iso}
                title={`${format(day.date, "MMM d")}${day.checkedIn ? " ✓" : ""}`}
                className="size-[14px] rounded-[3px] transition-colors"
                style={{
                  background: day.checkedIn
                    ? "var(--calm)"
                    : "var(--muted)",
                  opacity: day.checkedIn ? 1 : 0.5,
                }}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}
