import { describe, expect, it, vi } from "vitest"
import FocusPage from "@/app/(dashboard)/focus/page"

vi.mock("@/utils/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
}))
vi.mock("@/components/focus/timer", () => ({ FocusTimer: () => null }))
vi.mock("@/components/focus/focus-history", () => ({ FocusHistory: () => null, SessionHistory: () => null }))

describe("Focus URL duration", () => {
  it.each([
    ["1", 1], ["10", 10], ["120", 120],
    [undefined, null], ["0", null], ["121", null], ["500", null],
    ["abc", null], ["10.5", null], [["10", "20"], null],
  ])("passes %s as a validated one-session override", async (minutes, expected) => {
    vi.stubEnv("AUTH_DISABLED", "true")
    try {
      const page = await FocusPage({ searchParams: Promise.resolve({ autostart: "1", minutes }) })
      expect(page.props.minutesOverride).toBe(expected)
      expect(page.props.autoStart).toBe(true)
    } finally { vi.unstubAllEnvs() }
  })

  it("does not autostart an ambiguous repeated parameter", async () => {
    vi.stubEnv("AUTH_DISABLED", "true")
    try {
      const page = await FocusPage({ searchParams: Promise.resolve({ autostart: ["1", "1"] }) })
      expect(page.props.autoStart).toBe(false)
    } finally { vi.unstubAllEnvs() }
  })
})
