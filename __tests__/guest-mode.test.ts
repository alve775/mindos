import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import DashboardPage from "@/app/(dashboard)/page"
import FocusPage from "@/app/(dashboard)/focus/page"
import TasksPage from "@/app/(dashboard)/tasks/page"
import InsightsPage from "@/app/(dashboard)/insights/page"
import SettingsPage from "@/app/(dashboard)/settings/page"
import Signup from "@/app/signup/page"
import ForgotPassword from "@/app/forgot-password/page"
import ResetPassword from "@/app/reset-password/page"
import { GET as authCallbackGet } from "@/app/auth/callback/route"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { buildWeek } from "@/lib/day-state"

const createClientSpy = vi.fn(async () => ({
  auth: { getUser: async () => ({ data: { user: null } }) },
}))
const redirectSpy = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`)
})

vi.mock("@/utils/supabase/server", () => ({ createClient: () => createClientSpy() }))
vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirectSpy(url),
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
    expect(createClientSpy).toHaveBeenCalledTimes(guest ? 0 : 1)
  })

  it("skips createClient across all dashboard pages in guest mode", async () => {
    vi.stubEnv("AUTH_DISABLED", "true")
    await DashboardPage()
    await FocusPage({ searchParams: Promise.resolve({}) })
    await TasksPage()
    await InsightsPage()
    await SettingsPage()
    expect(createClientSpy).not.toHaveBeenCalled()
  })

  it("redirects signup, password pages and auth callback to / in guest mode", async () => {
    vi.stubEnv("AUTH_DISABLED", "true")
    await expect(Signup({ searchParams: Promise.resolve({ message: "" }) })).rejects.toThrow("NEXT_REDIRECT:/")
    await expect(ForgotPassword({ searchParams: Promise.resolve({ message: "" }) })).rejects.toThrow("NEXT_REDIRECT:/")
    await expect(ResetPassword({ searchParams: Promise.resolve({ message: "" }) })).rejects.toThrow("NEXT_REDIRECT:/")
    const response = await authCallbackGet(new Request("https://app.example/auth/callback?code=abc&redirect_to=/reset-password"))
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("https://app.example/")
    expect(createClientSpy).not.toHaveBeenCalled()
  })
})
