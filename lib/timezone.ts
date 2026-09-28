// Timezone helpers shared by server code.
// The browser writes its IANA timezone into the `tz` cookie (see components/timezone-sync.tsx)
// so "today" and day boundaries match the user's wall clock instead of the server's (UTC on Vercel).

export const TZ_COOKIE = "tz"

export function isValidTimeZone(tz: string | undefined | null): tz is string {
  if (!tz) return false
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz })
    return true
  } catch {
    return false
  }
}

// "YYYY-MM-DD" for the given instant as seen in `tz`
export function localDateString(tz: string, date: Date = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date)
}

// Offset of `tz` from UTC at the given instant, in milliseconds (e.g. +6h for Asia/Dhaka)
function tzOffsetMs(tz: string, instant: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant))
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value)
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"))
  return asUtc - (instant - (instant % 1000))
}

// UTC instant at which the local calendar day `date` ("YYYY-MM-DD") begins in `tz`.
// Usually local midnight; in zones that skip midnight for DST (e.g. America/Santiago) it's 01:00.
function startOfLocalDay(date: string, tz: string): number {
  const naive = Date.parse(`${date}T00:00:00.000Z`)
  // Midnight under the offset in effect just before and just after the day boundary
  const a = naive - tzOffsetMs(tz, naive)
  const b = naive - tzOffsetMs(tz, a)
  // Earliest candidate that actually falls on `date` locally; when midnight is skipped,
  // one candidate lands on the previous day and the other is the first instant of `date`
  const onDate = [a, b].filter(t => localDateString(tz, new Date(t)) === date)
  return onDate.length > 0 ? Math.min(...onDate) : Math.max(a, b)
}

// Half-open UTC range [start, end) covering the local calendar day `date` in `tz`
export function localDayRangeUtc(date: string, tz: string): { start: string; end: string } {
  const next = new Date(`${date}T00:00:00.000Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  const nextDate = next.toISOString().slice(0, 10)
  return {
    start: new Date(startOfLocalDay(date, tz)).toISOString(),
    end: new Date(startOfLocalDay(nextDate, tz)).toISOString(),
  }
}
