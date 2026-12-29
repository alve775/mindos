import { describe, expect, it } from "vitest"
import { sessionMinutes } from "@/lib/focus-duration"

describe("Focus session duration", () => {
  const custom = { focus: 37, short: 7, long: 19 }
  it("uses custom settings as the initial and later-session fallback", () => {
    expect(sessionMinutes(custom, "focus", null)).toBe(37)
    expect(sessionMinutes(custom, "focus", 10)).toBe(10)
    expect(sessionMinutes(custom, "focus", null)).toBe(37)
  })
  it("always reads configured durations for breaks", () => {
    expect(sessionMinutes(custom, "short", 10)).toBe(7)
    expect(sessionMinutes(custom, "long", 10)).toBe(19)
  })
  it.each([0, -1, NaN, Infinity, undefined])("falls back from invalid settings %s", focus => {
    expect(sessionMinutes({ ...custom, focus }, "focus")).toBe(25)
  })
  it("retains the settings cap of 1440 and rounds fractions", () => {
    expect(sessionMinutes({ ...custom, focus: 2000 }, "focus")).toBe(1440)
    expect(sessionMinutes({ ...custom, focus: 37.4 }, "focus")).toBe(37)
  })
})
