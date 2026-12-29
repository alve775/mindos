import { describe, expect, it } from "vitest"
import {
  buildWeek, checkinStreak, getSkyPhase, isDarkPhase, isHardDay, lastNDates,
  loadWord, parseMinutesOverride, ringFractions,
} from "@/lib/day-state"

describe("getSkyPhase", () => {
  it.each([
    [0, "night"], [4, "night"], [5, "morning"], [11, "morning"], [12, "afternoon"],
    [16, "afternoon"], [17, "evening"], [20, "evening"], [21, "night"], [23, "night"],
  ])("hour %i is %s", (hour, phase) => expect(getSkyPhase(hour)).toBe(phase))
  it("only evening and night are dark", () => {
    expect(isDarkPhase("morning")).toBe(false)
    expect(isDarkPhase("afternoon")).toBe(false)
    expect(isDarkPhase("evening")).toBe(true)
    expect(isDarkPhase("night")).toBe(true)
  })
})

describe("isHardDay", () => {
  it("is false without a check-in", () => {
    expect(isHardDay(null)).toBe(false)
    expect(isHardDay(undefined)).toBe(false)
  })
  it("is false when values are missing", () => expect(isHardDay({ mood: null, stress: null })).toBe(false))
  it("triggers on low mood or high stress, inclusive", () => {
    expect(isHardDay({ mood: 3, stress: 2, sleepHours: 7 })).toBe(true)
    expect(isHardDay({ mood: 8, stress: 8, sleepHours: 0 })).toBe(true)
    expect(isHardDay({ mood: 8, stress: 8, sleepHours: 13 })).toBe(true)
    expect(isHardDay({ mood: 4, stress: 7, sleepHours: 7 })).toBe(false)
  })
  it("keeps a partial check-in ordinary even when its observed value crosses a threshold", () => {
    expect(isHardDay({ mood: 2, stress: null, sleepHours: 7 })).toBe(false)
    expect(isHardDay({ mood: null, stress: 9, sleepHours: 7 })).toBe(false)
    expect(isHardDay({ mood: 2, stress: 9, sleepHours: null })).toBe(false)
    expect(isHardDay({ mood: 2, stress: 9 })).toBe(false)
  })
  it("requires valid finite check-in values", () => {
    expect(isHardDay({ mood: 0, stress: 9, sleepHours: 7 })).toBe(false)
    expect(isHardDay({ mood: 2, stress: Number.NaN, sleepHours: 7 })).toBe(false)
    expect(isHardDay({ mood: 2, stress: 9, sleepHours: -1 })).toBe(false)
    expect(isHardDay({ mood: 2, stress: 9, sleepHours: 25 })).toBe(false)
    expect(isHardDay({ mood: 2, stress: 11, sleepHours: 7 })).toBe(false)
  })
})

describe("loadWord", () => {
  it("uses the existing 30/60 thresholds", () => {
    expect(loadWord(30)).toBe("Light")
    expect(loadWord(31)).toBe("Steady")
    expect(loadWord(60)).toBe("Steady")
    expect(loadWord(61)).toBe("Heavy")
  })
})

describe("checkinStreak", () => {
  it("counts back from today when today is checked in", () => {
    expect(checkinStreak(["2026-10-02", "2026-10-01", "2026-09-30"], "2026-10-02")).toBe(3)
  })
  it("counts back from yesterday when today is not checked in yet", () => {
    expect(checkinStreak(["2026-10-01", "2026-09-30"], "2026-10-02")).toBe(2)
  })
  it("stops at a gap and ignores duplicates and order", () => {
    expect(checkinStreak(["2026-09-28", "2026-10-02", "2026-10-01", "2026-10-01"], "2026-10-02")).toBe(2)
  })
  it("is 0 when neither today nor yesterday is checked in", () => {
    expect(checkinStreak(["2026-09-29"], "2026-10-02")).toBe(0)
  })
  it("is capped", () => {
    const dates = lastNDates("2026-10-02", 90)
    expect(checkinStreak(dates, "2026-10-02", 60)).toBe(60)
  })
  it("can count all sixty preceding days before today's check-in", () => {
    const dates = lastNDates("2026-10-02", 61).slice(0, -1)
    expect(checkinStreak(dates, "2026-10-02")).toBe(60)
  })
})

describe("ringFractions", () => {
  it("scales against the goal, 10 and 8 hours", () => {
    expect(ringFractions({ focusMinutes: 60, stress: 6, sleepHours: 7 })).toEqual({ focus: 0.5, calm: 0.4, sleep: 0.875 })
  })
  it("caps at 1 and passes missing values through as null", () => {
    expect(ringFractions({ focusMinutes: 300, stress: null, sleepHours: 12 })).toEqual({ focus: 1, calm: null, sleep: 1 })
    expect(ringFractions({ focusMinutes: 0 })).toEqual({ focus: 0, calm: null, sleep: null })
  })
})

describe("lastNDates and buildWeek", () => {
  it("lists the last n days oldest first, across a month boundary", () => {
    expect(lastNDates("2026-10-02", 3)).toEqual(["2026-09-30", "2026-10-01", "2026-10-02"])
  })
  it("leaves days without data as null, not 0", () => {
    const week = buildWeek("2026-10-02", { "2026-10-02": 36, "2026-09-30": 0 }, { "2026-10-01": 6.5 })
    expect(week).toHaveLength(7)
    expect(week[6]).toEqual({ date: "2026-10-02", load: 36, sleep: null })
    expect(week[5]).toEqual({ date: "2026-10-01", load: null, sleep: 6.5 })
    expect(week[4]).toEqual({ date: "2026-09-30", load: 0, sleep: null })
    expect(week[0].load).toBeNull()
  })
})

describe("parseMinutesOverride", () => {
  it("accepts whole minutes from 1 to 120", () => {
    expect(parseMinutesOverride("10")).toBe(10)
    expect(parseMinutesOverride("120")).toBe(120)
  })
  it.each([undefined, "", "0", "121", "500", "abc", "10.5", "-3"])("rejects %s", raw => {
    expect(parseMinutesOverride(raw)).toBeNull()
  })
})
