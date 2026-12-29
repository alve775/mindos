import { describe, expect, it } from "vitest"
import { getSuggestions } from "@/lib/wellbeing"

const ids = (input: Parameters<typeof getSuggestions>[0]) => getSuggestions(input).map(item => item.id)

describe("getSuggestions", () => {
  it("matches known tags after trimming and ignoring case, before other signals", () => {
    expect(ids({
      tags: [" RESTLESS ", "Tired", "overwhelmed", " lonely ", "tired"],
      journalMood: 2,
      checkin: { energy: 2, sleepHours: 4, stress: 9, mood: 2 },
      focusMinutes: 150,
    })).toEqual(["rest", "simplify", "connect", "move", "pause"])
  })

  it("returns only professional support for an explicit want professional support tag", () => {
    const suggestions = getSuggestions({ tags: ["tired", " WANT PROFESSIONAL SUPPORT "], checkin: { stress: 10 } })
    expect(suggestions.map(item => item.id)).toEqual(["support"])
    expect(suggestions[0].reason).toContain("Want professional support")
  })

  it("does not trigger professional support from plain support tag or substrings", () => {
    const suggestions = getSuggestions({ tags: ["support", "not tired", "supportive", "private detail"] })
    expect(suggestions.map(item => item.id)).toEqual(["simplify", "reflect"])
    expect(JSON.stringify(suggestions)).not.toMatch(/private detail|not tired|supportive/)
  })

  it("prioritizes journal mood, energy or sleep, stress, mood and focus in order", () => {
    expect(ids({ journalMood: 3, checkin: { energy: 3, sleepHours: 5, stress: 8, mood: 3 }, focusMinutes: 120 }))
      .toEqual(["connect", "rest", "pause"])
    expect(getSuggestions({ focusMinutes: 120 })[0]).toMatchObject({ id: "rest", reason: expect.stringContaining("two hours") })
    expect(ids({ checkin: { mood: 3 } })).toEqual(["connect", "simplify"])
  })

  it("treats zero hours as valid and missing or invalid ratings as absent", () => {
    expect(getSuggestions({ checkin: { sleepHours: 0 } })[0]).toMatchObject({ id: "rest", reason: expect.stringContaining("six hours") })
    expect(ids({ journalMood: null, checkin: { mood: 0, energy: NaN, stress: 11, sleepHours: null }, focusMinutes: Infinity }))
      .toEqual(["simplify", "reflect"])
    expect(ids({ checkin: { sleepHours: -1 } })).toEqual(["simplify", "reflect"])
  })

  it("offers two distinct choices without data and includes reasons for every choice", () => {
    const suggestions = getSuggestions({})
    expect(new Set(suggestions.map(item => item.id)).size).toBeGreaterThanOrEqual(2)
    for (const item of suggestions) {
      expect(item.title).toBeTruthy()
      expect(item.detail).toBeTruthy()
      expect(item.reason).toBeTruthy()
    }
  })

  it("retains the first reason when multiple signals suggest the same action", () => {
    const suggestions = getSuggestions({ tags: ["tired"], checkin: { sleepHours: 4 }, focusMinutes: 180 })
    expect(suggestions.filter(item => item.id === "rest")).toHaveLength(1)
    expect(suggestions[0].reason).toContain("Tired")
  })
})
