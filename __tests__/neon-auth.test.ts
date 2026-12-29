import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { GET } from "@/app/api/auth/[...path]/route"
import { resetPasswordForEmail, signIn, signUp, updatePassword, verifyEmail } from "@/app/actions/auth"
import { authMessage } from "@/lib/auth-messages"

const calls = vi.hoisted(() => ({
  emailLink: vi.fn(), register: vi.fn(), login: vi.fn(), verify: vi.fn(), request: vi.fn(), reset: vi.fn(),
}))
vi.mock("@/lib/neon/auth", () => ({
  getAuth: () => ({
    handler: () => ({ GET: calls.emailLink }),
    signUp: { email: calls.register },
    signIn: { email: calls.login },
    emailOtp: { verifyEmail: calls.verify },
    requestPasswordReset: calls.request,
    resetPassword: calls.reset,
  }),
}))
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url) } }))

const origin = "https://mindos.example.test"
const email = "test@example.test"
function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}
const link = (path: string[]) => GET(new Request(origin + "/api/auth/" + path.join("/")), {
  params: Promise.resolve({ path }),
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv("APP_URL", origin)
})
afterEach(() => vi.unstubAllEnvs())

describe("account entry and recovery", () => {
  it("uses configured email links and sends an unverified signup to verification", async () => {
    calls.register.mockResolvedValue({ data: { token: null }, error: null })
    await expect(signUp(form({ email, password: "example-only", callbackURL: "https://other.test" })))
      .rejects.toThrow("/verify-email?message=check-email")
    expect(calls.register).toHaveBeenCalledWith(expect.objectContaining({
      email, callbackURL: origin + "/login?message=email-verified",
    }))
    calls.verify.mockResolvedValue({ error: null })
    await expect(verifyEmail(form({ email, code: "012345" }))).rejects.toThrow("/login?message=email-verified")
    expect(calls.verify).toHaveBeenCalledWith({ email, otp: "012345" })
  })

  it("handles a pending verification without echoing arbitrary provider messages", async () => {
    calls.login.mockResolvedValue({ error: { code: "email_not_confirmed", status: 403, message: "provider detail" } })
    await expect(signIn(form({ email, password: "example-only" }))).rejects.toThrow("/verify-email?message=email-not-verified")
    expect(authMessage("provider detail")).toBeNull()
    expect(authMessage("__proto__")).toBeNull()
  })

  it("only sends reset links to the configured app", async () => {
    calls.request.mockResolvedValue({ error: null })
    await expect(resetPasswordForEmail(form({ email, redirectTo: "https://other.test" })))
      .rejects.toThrow("/forgot-password?message=reset-sent")
    expect(calls.request).toHaveBeenCalledWith({ email, redirectTo: origin + "/reset-password" })
  })

  it("rejects missing, malformed and reused reset tokens", async () => {
    const values = { password: "example-only", confirmPassword: "example-only" }
    for (const token of ["", "abc&next=elsewhere"]) {
      await expect(updatePassword(form({ ...values, token }))).rejects.toThrow("/forgot-password?message=link-invalid")
    }
    expect(calls.reset).not.toHaveBeenCalled()
    calls.reset.mockResolvedValue({ error: { status: 400, code: "INVALID_TOKEN" } })
    await expect(updatePassword(form({ ...values, token: "already-used" })))
      .rejects.toThrow("/forgot-password?message=link-invalid")
    expect(calls.reset).toHaveBeenCalledOnce()
  })
})

describe("email link proxy", () => {
  it("does not expose the full Auth API", async () => {
    for (const path of [["get-session"], ["admin", "list-users"], ["reset-password"], ["verify-email", "extra"]]) {
      expect((await link(path)).status).toBe(404)
    }
    expect(calls.emailLink).not.toHaveBeenCalled()
  })

  it("allows the app's response and refuses off-site redirects", async () => {
    calls.emailLink.mockResolvedValueOnce(Response.redirect(origin + "/login"))
    expect((await link(["verify-email"])).headers.get("location")).toBe(origin + "/login")
    for (const url of ["https://other.test", "//other.test", "https://mindos.example.test.other.test"]) {
      calls.emailLink.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: url } }))
      expect((await link(["reset-password", "example"])).headers.get("location")).toBe("/forgot-password?message=link-invalid")
    }
  })
})
