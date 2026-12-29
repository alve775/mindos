import { NEON_AUTH_SESSION_COOKIE_NAME, NEON_AUTH_SESSION_DATA_COOKIE_NAME } from "@neon/auth/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { signOut } from "@/app/actions/auth"

// The real action and session check run. Only Neon's two clients and Next's request APIs are fake.
const mocks = vi.hoisted(() => ({
  signOut: vi.fn(), getSession: vi.fn(), redirect: vi.fn(), setCookie: vi.fn(), jar: new Map<string, string>(),
}))
vi.mock("@neon/auth/next/server", () => ({ createNeonAuth: () => ({ signOut: mocks.signOut }) }))
vi.mock("@neon/auth/server", async importOriginal => ({
  ...await importOriginal<typeof import("@neon/auth/server")>(),
  createAuthServer: () => ({ getSession: mocks.getSession }),
}))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    has: (name: string) => mocks.jar.has(name),
    getAll: () => [...mocks.jar].map(([name, value]) => ({ name, value })),
    set: mocks.setCookie,
  }),
}))

const LOGOUT_UNCONFIRMED = { error: "Your session may still be active. Please try again." }
const refused = (status: number) => ({ data: null, error: { status, message: "internal host detail" } })

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => {})
  vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test")
  vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "synthetic-secret-for-tests-only-0000")
  mocks.jar.clear()
  mocks.jar.set(NEON_AUTH_SESSION_COOKIE_NAME, "synthetic-token")
  mocks.jar.set(NEON_AUTH_SESSION_DATA_COOKIE_NAME, "synthetic-data")
  mocks.jar.set("mindos_other", "keep")
})
afterEach(() => vi.unstubAllEnvs())

// The caller loads a new document after success, so the action itself never redirects.
describe("sign-out persistence boundary", () => {
  it("reports an unsuccessful sign-out without the auth server's own words", async () => {
    mocks.signOut.mockResolvedValue(refused(500))
    expect(await signOut()).toEqual(LOGOUT_UNCONFIRMED)
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it("reports success", async () => {
    mocks.signOut.mockResolvedValue({ data: { success: true }, error: null })
    expect(await signOut()).toEqual({ success: true })
    expect(mocks.signOut).toHaveBeenCalledOnce()
    expect(mocks.getSession).not.toHaveBeenCalled()
  })

  it("reports a failure when the connection throws", async () => {
    mocks.signOut.mockRejectedValue(new Error("Connection unavailable"))
    expect(await signOut()).toEqual(LOGOUT_UNCONFIRMED)
  })
})

describe("signing out of a session that has already ended", () => {
  it.each([
    ["no session", { data: null, error: null }],
    ["401", refused(401)],
  ])("succeeds and expires only the Neon Auth cookies when a fresh check answers %s", async (_case, session) => {
    mocks.signOut.mockResolvedValue(refused(401))
    mocks.getSession.mockResolvedValue(session)
    expect(await signOut()).toEqual({ success: true })
    expect(mocks.getSession).toHaveBeenCalledWith({ query: expect.objectContaining({ disableCookieCache: "true" }) })
    expect(mocks.setCookie.mock.calls.map(([name]) => name)).toEqual([NEON_AUTH_SESSION_COOKIE_NAME, NEON_AUTH_SESSION_DATA_COOKIE_NAME])
    // Browsers ignore a change to a __Secure- cookie unless it is marked Secure
    for (const [, value, options] of mocks.setCookie.mock.calls) {
      expect(value).toBe("")
      expect(options).toMatchObject({ maxAge: 0, path: "/", secure: true })
    }
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it("succeeds when the session cookie is already gone", async () => {
    mocks.jar.delete(NEON_AUTH_SESSION_COOKIE_NAME)
    mocks.signOut.mockResolvedValue(refused(401))
    expect(await signOut()).toEqual({ success: true })
    expect(mocks.setCookie.mock.calls.map(([name]) => name)).toEqual([NEON_AUTH_SESSION_DATA_COOKIE_NAME])
  })

  it.each([
    ["the session still works", () => mocks.getSession.mockResolvedValue({
      data: { session: { id: "synthetic" }, user: { id: "11111111-1111-4111-8111-111111111111", email: "ana@example.test" } }, error: null,
    })],
    ["the check meets an outage", () => mocks.getSession.mockResolvedValue(refused(503))],
    // How the SDK reports a 500 FAILED_TO_GET_SESSION
    ["the server fails to look the session up", () => mocks.getSession.mockResolvedValue({ data: null, error: { status: 401, code: "session_not_found" } })],
    ["the check can't connect", () => mocks.getSession.mockRejectedValue(new Error("Connection unavailable"))],
  ])("stays a failure and keeps the cookies when %s", async (_case, arrange) => {
    mocks.signOut.mockResolvedValue(refused(401))
    arrange()
    expect(await signOut()).toEqual(LOGOUT_UNCONFIRMED)
    expect(mocks.setCookie).not.toHaveBeenCalled()
  })

  it.each([400, 403, 429, 502])("does not treat a %i as an ended session", async status => {
    mocks.signOut.mockResolvedValue(refused(status))
    mocks.getSession.mockResolvedValue({ data: null, error: null })
    expect(await signOut()).toEqual(LOGOUT_UNCONFIRMED)
    expect(mocks.getSession).not.toHaveBeenCalled()
    expect(mocks.setCookie).not.toHaveBeenCalled()
  })
})
