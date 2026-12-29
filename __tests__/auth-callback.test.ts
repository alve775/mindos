import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { safeCallbackRedirect } from "@/lib/auth-redirect"
import { GET } from "@/app/auth/callback/route"

const exchangeSpy = vi.fn(async () => ({ data: { user: { email: "private@example.com" } }, error: null }))
vi.mock("@/utils/supabase/server", () => ({
  createClient: async () => ({
    auth: { exchangeCodeForSession: exchangeSpy },
  }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("AUTH_DISABLED", "false")
  vi.stubEnv("NEXT_PUBLIC_AUTH_DISABLED", "false")
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe("safeCallbackRedirect and auth callback route", () => {
  const origin = "https://app.example"

  it.each([
    ["/reset-password", "https://app.example/reset-password"],
    ["/reset-password?step=1", "https://app.example/reset-password?step=1"],
    ["@evil.example", "https://app.example/"],
    [".evil.example", "https://app.example/"],
    ["//evil.example", "https://app.example/"],
    ["/\\evil.example", "https://app.example/"],
    ["https://evil.example/phish", "https://app.example/"],
    [null, "https://app.example/"],
  ])("maps %j -> %s", (input, expected) => {
    expect(safeCallbackRedirect(input, origin)).toBe(expected)
  })

  it("enforces same-origin redirects in GET and does not log email addresses", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {})
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    const bad = await GET(new Request("https://app.example/auth/callback?code=abc&redirect_to=//evil.example"))
    expect(bad.headers.get("location")).toBe("https://app.example/")

    const ok = await GET(new Request("https://app.example/auth/callback?code=abc&redirect_to=/reset-password"))
    expect(ok.headers.get("location")).toBe("https://app.example/reset-password")

    const logged = [...logSpy.mock.calls, ...errSpy.mock.calls].flat().join(" ")
    expect(logged).not.toContain("private@example.com")
  })
})
