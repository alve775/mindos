import { createElement, type ComponentProps } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { GuestModeProvider } from "@/components/guest-mode-provider"
import { SettingsView } from "@/components/settings/settings-view"
import { Nav } from "@/components/shell/nav"
import { StreakCalendar } from "@/components/today/streak-calendar"

vi.mock("next/navigation", async importOriginal => ({
  ...await importOriginal<typeof import("next/navigation")>(),
  usePathname: () => "/", useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("@/app/actions/auth", () => ({ signOut: vi.fn() }))
vi.mock("@/app/actions/settings", () => ({ deleteAccount: vi.fn(), downloadUserData: vi.fn(), updateProfile: vi.fn() }))

const nav = (guest: boolean) =>
  renderToStaticMarkup(createElement(GuestModeProvider, { guest } as ComponentProps<typeof GuestModeProvider>, createElement(Nav)))

describe("account controls", () => {
  it("shows guests where their data is saved, with nothing to log out of", () => {
    const settings = renderToStaticMarkup(createElement(SettingsView, { user: { email: "guest" }, guestMode: true }))
    expect(settings).toContain("Saved in this browser")
    expect(settings).not.toMatch(/Signed in as|Log out/)
    expect(nav(true)).not.toContain("Account menu")
    expect(nav(true)).toContain('aria-label="Settings"')
  })

  it("keeps the account and log out controls for signed-in people", () => {
    const settings = renderToStaticMarkup(createElement(SettingsView, { user: { email: "a@example.com" }, guestMode: false }))
    expect(settings).toContain("Signed in as a@example.com")
    expect(settings).toContain("Log out")
    expect(nav(false)).toContain("Account menu")
  })
})

describe("streak calendar", () => {
  it("puts each label beside its own weekday and ends on the current week", () => {
    // 29 December 2026 is a Tuesday
    const markup = renderToStaticMarkup(createElement(StreakCalendar, { checkinDates: ["2026-12-28", "2026-12-29"], today: "2026-12-29" }))
    const cells = [...markup.matchAll(/<div[^>]*class="(flex h-0|aspect-square)[^>]*>([^<]*)<\/div>/g)]
    const labels = cells.filter(c => c[1] === "flex h-0").map(c => c[2])
    const days = cells.filter(c => c[1] === "aspect-square").map(c => c[0].match(/title="([^"]*)"/)?.[1] ?? "future")
    expect(labels).toEqual(["Mon", "", "Wed", "", "Fri", "", ""])
    expect(days).toHaveLength(84)
    expect(days.slice(-7)).toEqual(["Dec 28 ✓", "Dec 29 ✓", ...Array(5).fill("future")])
  })
})
