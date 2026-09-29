import { describe, expect, it } from "vitest"
import { computeLoadScore, summarizeSessions, UNRATED_DIFFICULTY } from "@/lib/cognitive-score"
import { computeGuestLoad, type FocusSession } from "@/lib/dataStore"
import { focusSessionCreateSchema, sessionRatingSchema } from "@/lib/validations"

describe("summarizeSessions", () => {
  it("returns zeros when there are no sessions", () => {
    expect(summarizeSessions([])).toEqual({ totalFocusMinutes: 0, totalDistractions: 0, avgDifficulty: 0, avgFocus: 0 })
  })

  it("sums minutes and distractions", () => {
    const s = summarizeSessions([
      { minutes: 25, difficulty: 6, focus: 7, distractions: 2 },
      { minutes: 50, difficulty: 8, focus: 9, distractions: 3 },
    ])
    expect(s.totalFocusMinutes).toBe(75)
    expect(s.totalDistractions).toBe(5)
  })

  it("averages the ratings of rated sessions", () => {
    const s = summarizeSessions([
      { minutes: 25, difficulty: 4, focus: 6, distractions: 0 },
      { minutes: 25, difficulty: 8, focus: 10, distractions: 0 },
    ])
    expect(s.avgDifficulty).toBe(6)
    expect(s.avgFocus).toBe(8)
  })

  it("ignores unrated sessions in the averages instead of counting them as zero", () => {
    const s = summarizeSessions([
      { minutes: 25, difficulty: 9, focus: 3, distractions: 0 },
      { minutes: 25, difficulty: null, focus: null, distractions: 0 },
      { minutes: 25, distractions: 0 },
    ])
    expect(s.avgDifficulty).toBe(9)
    expect(s.avgFocus).toBe(3)
    expect(s.totalFocusMinutes).toBe(75)
  })

  it("treats sessions that are all unrated as medium difficulty, with no focus average", () => {
    const s = summarizeSessions([{ minutes: 25, difficulty: null, focus: null, distractions: 0 }])
    expect(s.avgDifficulty).toBe(UNRATED_DIFFICULTY)
    expect(s.avgFocus).toBe(0)
  })

  it("makes the score change with the rating — the point of asking", () => {
    const base = { minutes: 60, focus: 5, distractions: 0 }
    const score = (difficulty: number) => {
      const s = summarizeSessions([{ ...base, difficulty }])
      return computeLoadScore({
        totalFocusMinutes: s.totalFocusMinutes,
        avgDifficulty: s.avgDifficulty,
        stress: 5,
        sleepHours: 7,
        totalDistractions: s.totalDistractions,
      }).loadScore
    }
    expect(score(9)).toBeGreaterThan(score(5))
    expect(score(5)).toBeGreaterThan(score(1))
  })
})

describe("guest and signed-in scoring agree", () => {
  const day = "2026-09-29"
  const at = (h: number) => new Date(2026, 8, 29, h).toISOString() // local time, matches how guest days are keyed
  const session = (over: Partial<FocusSession>): FocusSession => ({
    id: "x",
    startTime: at(9),
    endTime: at(10),
    durationMinutes: 50,
    type: "focus",
    distractions: 2,
    ...over,
  })

  it("gives a guest the same score as the shared formula for the same rated sessions", () => {
    const guest = computeGuestLoad(day, { date: day, mood: 6, energy: 6, stress: 7, sleepHours: 6 }, [
      session({ perceivedDifficulty: 8, perceivedFocus: 6 }),
    ])
    const s = summarizeSessions([{ minutes: 50, difficulty: 8, focus: 6, distractions: 2 }])
    const shared = computeLoadScore({
      totalFocusMinutes: s.totalFocusMinutes,
      avgDifficulty: s.avgDifficulty,
      stress: 7,
      sleepHours: 6,
      totalDistractions: s.totalDistractions,
    })
    expect(guest.load).toBe(shared.loadScore)
    expect(guest.explanation).toBe(shared.explanation)
  })

  it("ignores breaks and unfinished sessions", () => {
    const withExtras = computeGuestLoad(day, undefined, [
      session({ perceivedDifficulty: 7, perceivedFocus: 7 }),
      session({ type: "short", durationMinutes: 5 }),
      session({ endTime: undefined }),
    ])
    const only = computeGuestLoad(day, undefined, [session({ perceivedDifficulty: 7, perceivedFocus: 7 })])
    expect(withExtras.load).toBe(only.load)
  })

  it("scores a higher-difficulty guest day higher", () => {
    const low = computeGuestLoad(day, undefined, [session({ perceivedDifficulty: 2, perceivedFocus: 5 })])
    const high = computeGuestLoad(day, undefined, [session({ perceivedDifficulty: 9, perceivedFocus: 5 })])
    expect(high.load).toBeGreaterThan(low.load)
  })
})

describe("sessionRatingSchema", () => {
  it.each([1, 5, 10])("accepts %i", n => {
    expect(sessionRatingSchema.safeParse({ perceived_difficulty: n, perceived_focus: n }).success).toBe(true)
  })

  it.each([
    { perceived_difficulty: 0, perceived_focus: 5 },
    { perceived_difficulty: 11, perceived_focus: 5 },
    { perceived_difficulty: 5, perceived_focus: 5.5 },
    { perceived_difficulty: "5", perceived_focus: 5 },
    { perceived_difficulty: 5 },
    {},
  ])("rejects %j", input => {
    expect(sessionRatingSchema.safeParse(input).success).toBe(false)
  })
})

describe("focusSessionCreateSchema", () => {
  const ok = {
    task_id: null,
    start_time: "2026-09-29T09:00:00.000Z",
    end_time: "2026-09-29T09:25:00.000Z",
    planned_minutes: 25,
    actual_minutes: 25,
    distraction_count: 1,
    break_count: 0,
    notes: "",
  }

  it("accepts what the timer sends", () => {
    expect(focusSessionCreateSchema.safeParse(ok).success).toBe(true)
  })

  it("does not take ratings — they are added later", () => {
    const r = focusSessionCreateSchema.safeParse({ ...ok, perceived_difficulty: 9 })
    expect(r.success).toBe(true)
    if (r.success) expect("perceived_difficulty" in r.data).toBe(false)
  })

  it.each([
    { end_time: "2026-09-29T08:00:00.000Z" },
    { actual_minutes: 0 },
    { actual_minutes: 2000 },
    { distraction_count: -1 },
    { task_id: "not-a-uuid" },
    { start_time: "yesterday" },
  ])("rejects %j", override => {
    expect(focusSessionCreateSchema.safeParse({ ...ok, ...override }).success).toBe(false)
  })
})
