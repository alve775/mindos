import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { buildWeek } from "@/lib/day-state"

const clock = vi.hoisted(() => ({ today: "2026-10-02" }))
vi.mock("@/components/shell/use-local-date", () => ({ useLocalDate: () => clock.today, getDeviceDate: () => clock.today }))
// Server actions are I/O boundaries. These tests render the real view and controls without writes.
vi.mock("@/app/actions/checkin", () => ({ createCheckin: async () => ({ success: true }) }))
vi.mock("@/app/actions/task", () => ({ toggleTaskStatus: async () => ({ success: true }) }))
vi.mock("@/lib/metrics-feedback", () => ({ showMetricsWarning: () => {} }))

const base = {
  user: { email: "test@example.com" }, serverToday: "2026-10-02", checkin: null,
  metrics: { load_score: 42, explanation: "A steady day." },
  tasks: Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, title: `Task ${i}`, status: "todo" as const, priority: i + 1 })),
  week: buildWeek("2026-10-02", { "2026-10-02": 42 }, {}),
  streak: 1, checkinDates: ["2026-10-01"], focusMinutesToday: 25,
}

beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_AUTH_DISABLED", "false"); clock.today = base.serverToday })
afterEach(() => { vi.unstubAllEnvs() })

describe("Today composition", () => {
  it("keeps the check-in in the hero even when completed focus has produced a score", () => {
    const markup = renderToStaticMarkup(createElement(DashboardView, base))
    expect(markup).toContain("How is your mood right now?")
    expect(markup).not.toContain("cognitive load today")
    expect(markup).toContain("https://findahelpline.com/")
    expect(markup).not.toContain("Get a suggestion")
    expect(markup).toContain("25 of 120 min")
    expect(markup).toContain("calm Not logged, sleep Not logged")
    expect(markup).toContain('aria-label="Cognitive load"')
  })

  it("shows five tasks and the goal after an ordinary complete check-in", () => {
    const markup = renderToStaticMarkup(createElement(DashboardView, {
      ...base, checkin: { date: base.serverToday, mood: 6, energy: 5, stress: 4, sleep_hours: 7 },
    }))
    expect([...markup.matchAll(/<li\b/g)]).toHaveLength(5)
    expect(markup).toContain("25 of 120 min")
    expect(markup).toContain("All tasks")
    expect(markup).toContain("Steady")
    expect(markup).toContain("Get a suggestion")
    expect(markup).not.toContain("Why this?")
  })

  it("shows one task, two exact ten-minute links and no ring goal on a hard day", () => {
    const markup = renderToStaticMarkup(createElement(DashboardView, {
      ...base, checkin: { date: base.serverToday, mood: 2, energy: 5, stress: 4, sleep_hours: 7 },
    }))
    expect([...markup.matchAll(/<li\b/g)]).toHaveLength(1)
    expect([...markup.matchAll(/href="\/focus\?autostart=1&amp;minutes=10"/g)]).toHaveLength(2)
    expect(markup).toContain("Go gently today")
    expect(markup).toContain("Get a suggestion")
    expect(markup).not.toContain("of 120")
  })

  it("keeps a partial low-mood check-in ordinary", () => {
    const markup = renderToStaticMarkup(createElement(DashboardView, {
      ...base, checkin: { date: base.serverToday, mood: 2, energy: 5, stress: null, sleep_hours: 7 },
    }))
    expect([...markup.matchAll(/<li\b/g)]).toHaveLength(5)
    expect(markup).not.toContain("Go gently today")
    expect(markup).toContain("calm Not logged")
  })

  it("discards dated server hero/focus values at midnight before the refresh returns", () => {
    clock.today = "2026-10-03"
    const markup = renderToStaticMarkup(createElement(DashboardView, {
      ...base, checkin: { date: base.serverToday, mood: 2, energy: 5, stress: 9, sleep_hours: 7 },
    }))
    expect(markup).toContain("How is your mood right now?")
    expect(markup).not.toContain("Go gently today")
    expect(markup).toContain("Focus 0 of 120 min, calm Not logged, sleep Not logged")
    expect(markup).toContain("2026-10-03: no data")
  })
})
