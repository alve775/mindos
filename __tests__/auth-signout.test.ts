import { beforeEach, describe, expect, it, vi } from "vitest"
import { signOut } from "@/app/actions/auth"

const mocks = vi.hoisted(() => ({ signOut: vi.fn(), redirect: vi.fn() }))
vi.mock("@/utils/supabase/server", () => ({
  createClient: async () => ({ auth: { signOut: mocks.signOut } }),
}))
vi.mock("next/headers", () => ({ headers: vi.fn() }))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))

beforeEach(() => { vi.resetAllMocks() })

describe("sign-out persistence boundary", () => {
  it("reports an unsuccessful sign-out without redirecting", async () => {
    mocks.signOut.mockResolvedValue({ error: { message: "Session could not be cleared" } })
    expect(await signOut()).toEqual({ error: "Session could not be cleared" })
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it("redirects to login after sign-out succeeds", async () => {
    mocks.signOut.mockResolvedValue({ error: null })
    mocks.redirect.mockImplementation(() => { throw new Error("NEXT_REDIRECT") })
    await expect(signOut()).rejects.toThrow("NEXT_REDIRECT")
    expect(mocks.signOut).toHaveBeenCalledOnce()
    expect(mocks.redirect).toHaveBeenCalledWith("/login")
  })

  it("does not redirect when the connection throws", async () => {
    mocks.signOut.mockRejectedValue(new Error("Connection unavailable"))
    await expect(signOut()).rejects.toThrow("Connection unavailable")
    expect(mocks.redirect).not.toHaveBeenCalled()
  })
})
