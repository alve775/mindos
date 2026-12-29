import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import DashboardPage from "@/app/(dashboard)/page"
import FocusPage from "@/app/(dashboard)/focus/page"
import TasksPage from "@/app/(dashboard)/tasks/page"
import InsightsPage from "@/app/(dashboard)/insights/page"
import SettingsPage from "@/app/(dashboard)/settings/page"
import JournalPage from "@/app/(dashboard)/journal/page"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { buildWeek } from "@/lib/day-state"

const createClientSpy = vi.fn()
const getCloudSessionSpy = vi.fn()
const queryJournalSpy = vi.fn()

vi.mock("@/utils/supabase/server", () => ({ createClient: () => createClientSpy() }))
vi.mock("@/lib/neon/auth", () => ({ getCloudSession: () => getCloudSessionSpy(), getAuth: () => getCloudSessionSpy() }))
vi.mock("@/lib/neon/journal", () => ({ listJournalEntries: () => queryJournalSpy() }))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dashboard",
}))
vi.mock("@/lib/timezone-server", () => ({ getUserToday: async () => "2026-10-14" }))
vi.mock("@/components/shell/nav", () => ({ Nav: () => null }))
vi.mock("@/components/shell/day-mode-sync", () => ({ DayModeSync: () => null }))
vi.mock("@/components/shell/use-local-date", () => ({ useLocalDate: () => "2026-10-14", getDeviceDate: () => "2026-10-14" }))
vi.mock("@/app/actions/checkin", () => ({ createCheckin: vi.fn() }))
vi.mock("@/app/actions/task", () => ({ toggleTaskStatus: vi.fn(), createTask: vi.fn(), updateTask: vi.fn(), deleteTask: vi.fn() }))
vi.mock("@/app/actions/auth", () => ({ signOut: vi.fn(), resetPasswordForEmail: vi.fn(), updatePassword: vi.fn() }))
vi.mock("@/app/actions/settings", () => ({ deleteAccount: vi.fn(), downloadUserData: vi.fn(), updateProfile: vi.fn() }))
vi.mock("@/lib/metrics-feedback", () => ({ showMetricsWarning: vi.fn() }))

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllEnvs())

function expectNoAccountCalls() {
  expect(createClientSpy).not.toHaveBeenCalled()
  expect(getCloudSessionSpy).not.toHaveBeenCalled()
  expect(queryJournalSpy).not.toHaveBeenCalled()
}

describe("browser-only pages", () => {
  it.each([["false"], ["true"], [undefined]])("stay browser-only when the old AUTH_DISABLED flag is %s", async flag => {
    vi.stubEnv("AUTH_DISABLED", flag)
    vi.stubEnv("NEXT_PUBLIC_AUTH_DISABLED", flag)
    const children = createElement(DashboardView, {
      user: { email: "test@example.com" }, serverToday: "2026-10-14", checkin: null,
      tasks: [], metrics: null, week: buildWeek("2026-10-14", {}, {}),
      streak: 0, checkinDates: [], focusMinutesToday: 25,
    })
    const markup = renderToStaticMarkup(await DashboardLayout({ children }))
    // Guest data is browser-local, so Today waits for hydration instead of showing account data.
    expect(markup).not.toContain("25 of 120 min")
    expect(markup).toContain('class="min-h-[70vh]"')
    expectNoAccountCalls()
  })

  it("never ask who is signed in or query an account", async () => {
    await DashboardPage()
    await FocusPage({ searchParams: Promise.resolve({}) })
    await JournalPage()
    TasksPage()
    InsightsPage()
    SettingsPage()
    expectNoAccountCalls()
  })
})
