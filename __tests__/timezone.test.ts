import { describe, expect, it } from "vitest"
import { isValidTimeZone, localDateString, localDayRangeUtc, TZ_COOKIE } from "@/lib/timezone"

const hours = (r: { start: string; end: string }) => (Date.parse(r.end) - Date.parse(r.start)) / 3_600_000

describe("TZ_COOKIE", () => {
  it("is 'tz'", () => {
    expect(TZ_COOKIE).toBe("tz")
  })
})

describe("localDayRangeUtc", () => {
  it("covers a UTC+6 day (Asia/Dhaka)", () => {
    const r = localDayRangeUtc("2026-09-29", "Asia/Dhaka")
    expect(r).toEqual({ start: "2026-09-28T18:00:00.000Z", end: "2026-09-29T18:00:00.000Z" })
    expect(hours(r)).toBe(24)
  })

  it("is the plain UTC day for UTC", () => {
    expect(localDayRangeUtc("2026-09-29", "UTC")).toEqual({
      start: "2026-09-29T00:00:00.000Z",
      end: "2026-09-30T00:00:00.000Z",
    })
  })

  it("handles a half-hour offset (Asia/Kolkata, UTC+5:30)", () => {
    const r = localDayRangeUtc("2026-09-29", "Asia/Kolkata")
    expect(r).toEqual({ start: "2026-09-28T18:30:00.000Z", end: "2026-09-29T18:30:00.000Z" })
  })

  it("crosses month and year boundaries for a negative offset (Pacific/Honolulu, UTC-10)", () => {
    const r = localDayRangeUtc("2026-12-31", "Pacific/Honolulu")
    expect(r).toEqual({ start: "2026-12-31T10:00:00.000Z", end: "2027-01-01T10:00:00.000Z" })
    expect(hours(r)).toBe(24)
  })

  it("rolls the next day over month ends", () => {
    expect(localDayRangeUtc("2026-02-28", "UTC").end).toBe("2026-03-01T00:00:00.000Z")
    expect(localDayRangeUtc("2028-02-28", "UTC").end).toBe("2028-02-29T00:00:00.000Z")
  })

  it("produces a 23h day at US DST start (America/New_York, 2026-03-08)", () => {
    const r = localDayRangeUtc("2026-03-08", "America/New_York")
    expect(r).toEqual({ start: "2026-03-08T05:00:00.000Z", end: "2026-03-09T04:00:00.000Z" })
    expect(hours(r)).toBe(23)
  })

  it("produces a 25h day at US DST end (America/New_York, 2026-11-01)", () => {
    const r = localDayRangeUtc("2026-11-01", "America/New_York")
    expect(r).toEqual({ start: "2026-11-01T04:00:00.000Z", end: "2026-11-02T05:00:00.000Z" })
    expect(hours(r)).toBe(25)
  })

  it("has adjacent days that tile without gaps or overlap across DST", () => {
    const a = localDayRangeUtc("2026-03-07", "America/New_York")
    const b = localDayRangeUtc("2026-03-08", "America/New_York")
    expect(a.end).toBe(b.start)
  })
})

describe("localDayRangeUtc when DST skips midnight (America/Santiago)", () => {
  // Chile springs forward at 00:00 on 2026-09-06 (-04 -> -03): local midnight doesn't exist,
  // so that day starts at 01:00 local and is 23h long
  it("keeps the day before at 24h", () => {
    const r = localDayRangeUtc("2026-09-05", "America/Santiago")
    expect(r).toEqual({ start: "2026-09-05T04:00:00.000Z", end: "2026-09-06T04:00:00.000Z" })
    expect(hours(r)).toBe(24)
  })

  it("starts the transition day at 01:00 local and makes it 23h", () => {
    const r = localDayRangeUtc("2026-09-06", "America/Santiago")
    expect(r).toEqual({ start: "2026-09-06T04:00:00.000Z", end: "2026-09-07T03:00:00.000Z" })
    expect(hours(r)).toBe(23)
    expect(localDateString("America/Santiago", new Date(r.start))).toBe("2026-09-06")
  })

  it("handles the fall-back day (2026-04-04) as 25h", () => {
    const r = localDayRangeUtc("2026-04-04", "America/Santiago")
    expect(r).toEqual({ start: "2026-04-04T03:00:00.000Z", end: "2026-04-05T04:00:00.000Z" })
    expect(hours(r)).toBe(25)
  })
})

describe("localDateString", () => {
  const instant = new Date("2026-09-28T21:30:00Z")

  it("returns the next calendar day in Asia/Dhaka", () => {
    expect(localDateString("Asia/Dhaka", instant)).toBe("2026-09-29")
  })

  it("returns the same calendar day in America/Los_Angeles", () => {
    expect(localDateString("America/Los_Angeles", instant)).toBe("2026-09-28")
  })

  it("defaults to the current instant", () => {
    expect(localDateString("UTC")).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe("isValidTimeZone", () => {
  it.each(["UTC", "Asia/Dhaka", "America/New_York", "Pacific/Honolulu"])("accepts %s", tz => {
    expect(isValidTimeZone(tz)).toBe(true)
  })

  it.each(["Not/AZone", "", "garbage"])("rejects %j", tz => {
    expect(isValidTimeZone(tz)).toBe(false)
  })

  it("rejects undefined and null", () => {
    expect(isValidTimeZone(undefined)).toBe(false)
    expect(isValidTimeZone(null)).toBe(false)
  })
})
