import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getDeviceDate, subscribeLocalDate } from "@/components/shell/use-local-date"

let stop: (() => void) | undefined

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 9, 2, 23, 59, 59))
  vi.stubGlobal("window", new EventTarget())
  vi.stubGlobal("document", new EventTarget())
})
afterEach(() => {
  stop?.()
  stop = undefined
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("device-local date clock", () => {
  it("notifies at midnight without needing a data write or reload", () => {
    const dates: string[] = []
    stop = subscribeLocalDate(() => dates.push(getDeviceDate()))
    expect(getDeviceDate()).toBe("2026-10-02")
    vi.advanceTimersByTime(1000)
    expect(dates).toEqual(["2026-10-03"])
    vi.advanceTimersByTime(60_000)
    expect(dates).toHaveLength(1)
  })

  it("catches a sleeping tab up when it becomes visible", () => {
    const dates: string[] = []
    stop = subscribeLocalDate(() => dates.push(getDeviceDate()))
    vi.setSystemTime(new Date(2026, 9, 3, 10))
    document.dispatchEvent(new Event("visibilitychange"))
    expect(dates).toEqual(["2026-10-03"])
  })

  it("shares one clock and releases timers and event listeners when the last view unmounts", () => {
    const dates: string[] = []
    const first = subscribeLocalDate(() => dates.push("first"))
    const second = subscribeLocalDate(() => dates.push("second"))
    expect(vi.getTimerCount()).toBe(1)
    first()
    vi.advanceTimersByTime(1000)
    expect(dates).toEqual(["second"])
    second()
    expect(vi.getTimerCount()).toBe(0)
    vi.setSystemTime(new Date(2026, 9, 4, 10))
    window.dispatchEvent(new Event("focus"))
    expect(dates).toEqual(["second"])
  })
})
