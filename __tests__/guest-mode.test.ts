import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { buildWeek } from "@/lib/day-state"

vi.mock("@/utils/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }))
vi.mock("@/lib/timezone-server", () => ({ getUserToday: async () => "2026-10-14" }))
vi.mock("@/components/shell/nav", () => ({ Nav: () => null }))
vi.mock("@/components/shell/day-mode-sync", () => ({ DayModeSync: () => null }))
vi.mock("@/components/shell/use-local-date", () => ({ useLocalDate: () => "2026-10-14", getDeviceDate: () => "2026-10-14" }))
vi.mock("@/app/actions/checkin", () => ({ createCheckin: vi.fn() }))
vi.mock("@/app/actions/task", () => ({ toggleTaskStatus: vi.fn() }))
vi.mock("@/lib/metrics-feedback", () => ({ showMetricsWarning: vi.fn() }))

afterEach(() => vi.unstubAllEnvs())

describe("server-to-browser guest mode", () => {
  it.each([
    ["true", undefined, true],
    ["true", "false", true],
    [undefined, "true", true],
    ["false", "true", true],
    ["false", "false", false],
    [undefined, undefined, false],
  ])("AUTH_DISABLED=%s and NEXT_PUBLIC_AUTH_DISABLED=%s select guest=%s throughout the dashboard", async (privateFlag, publicFlag, guest) => {
    vi.stubEnv("AUTH_DISABLED", privateFlag)
    vi.stubEnv("NEXT_PUBLIC_AUTH_DISABLED", publicFlag)
    const children = createElement(DashboardView, {
      user: { email: "test@example.com" }, serverToday: "2026-10-14", checkin: null,
      tasks: [], metrics: null, week: buildWeek("2026-10-14", {}, {}),
      streak: 0, checkinDates: [], focusMinutesToday: 25,
    })
    const markup = renderToStaticMarkup(await DashboardLayout({ children }))
    // Guest data is browser-local, so Today waits for hydration instead of showing account data.
    expect(markup.includes("25 of 120 min")).toBe(!guest)
    expect(markup.includes('class="min-h-[70vh]"')).toBe(guest)
  })
})
