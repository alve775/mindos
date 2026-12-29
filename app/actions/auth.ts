"use server"

import type { NeonAuth } from "@neon/auth/next/server"
import { redirect } from "next/navigation"
import type { AuthMessageCode } from "@/lib/auth-messages"
import { clearAuthCookies, getAuth, getCloudSession } from "@/lib/neon/auth"
import { appOrigin } from "@/lib/neon/env"
import { emailSchema, passwordSchema, resetTokenSchema, verificationCodeSchema } from "@/lib/validations"

type AuthFailure = { code?: string; status?: number }

// Runs one Neon Auth call. A missing setting or lost connection becomes a failure, not a crash page.
async function callAuth<T>(
  call: (auth: NeonAuth) => Promise<{ data: T | null; error: AuthFailure | null }>,
): Promise<{ data: T | null; error: AuthFailure | null }> {
  try {
    return await call(getAuth())
  } catch (error) {
    console.error("[neon-auth] Request failed:", error instanceof Error ? error.name : "unknown")
    return { data: null, error: { status: 503 } }
  }
}

function failureCode(error: AuthFailure, otherwise: AuthMessageCode): AuthMessageCode {
  if (error.status === 429) return "rate-limited"
  if (!error.status || error.status >= 500) return "unavailable"
  return otherwise
}

function redirectWith(path: string, message: AuthMessageCode): never {
  redirect(`${path}?message=${message}`)
}

export async function signIn(formData: FormData) {
  const email = emailSchema.safeParse(formData.get("email"))
  const password = formData.get("password")
  if (!email.success || typeof password !== "string" || !password) return redirectWith("/login", "invalid-credentials")

  const { error } = await callAuth(auth => auth.signIn.email({ email: email.data, password }))
  // The SDK renames Better Auth's EMAIL_NOT_VERIFIED to this
  if (error?.code === "email_not_confirmed") return redirectWith("/verify-email", "email-not-verified")
  if (error) return redirectWith("/login", failureCode(error, "invalid-credentials"))
  redirect("/app/journal")
}

export async function signUp(formData: FormData) {
  const email = emailSchema.safeParse(formData.get("email"))
  if (!email.success) return redirectWith("/signup", "invalid-email")
  const password = passwordSchema.safeParse(formData.get("password"))
  if (!password.success) return redirectWith("/signup", "password-rules")

  const { data, error } = await callAuth(auth => auth.signUp.email({
    email: email.data,
    password: password.data,
    name: email.data.split("@")[0],
    callbackURL: `${appOrigin()}/login?message=email-verified`,
  }))
  if (error) {
    return redirectWith("/signup", error.code === "weak_password" ? "password-rules" : failureCode(error, "signup-failed"))
  }
  // No token means the project requires a verified email. An address already in use gets the same answer.
  if (!data?.token) return redirectWith("/verify-email", "check-email")
  redirect("/app/journal")
}

export async function verifyEmail(formData: FormData) {
  const email = emailSchema.safeParse(formData.get("email"))
  if (!email.success) return redirectWith("/verify-email", "invalid-email")
  const code = verificationCodeSchema.safeParse(formData.get("code"))
  if (!code.success) return redirectWith("/verify-email", "invalid-code")

  const { error } = await callAuth(auth => auth.emailOtp.verifyEmail({ email: email.data, otp: code.data }))
  if (error) return redirectWith("/verify-email", failureCode(error, "invalid-code"))
  // Neon may sign the person in here. The login page then sends them straight to their journal.
  redirectWith("/login", "email-verified")
}

export async function resendVerification(formData: FormData) {
  const email = emailSchema.safeParse(formData.get("email"))
  if (!email.success) return redirectWith("/verify-email", "invalid-email")

  const { error } = await callAuth(auth => auth.emailOtp.sendVerificationOtp({ email: email.data, type: "email-verification" }))
  // The same answer whether or not the account exists
  redirectWith("/verify-email", error ? failureCode(error, "code-sent") : "code-sent")
}

export async function resetPasswordForEmail(formData: FormData) {
  const email = emailSchema.safeParse(formData.get("email"))
  if (!email.success) return redirectWith("/forgot-password", "invalid-email")

  const { error } = await callAuth(auth => auth.requestPasswordReset({
    email: email.data,
    redirectTo: `${appOrigin()}/reset-password`,
  }))
  // A refusal here means setup is wrong (such as an untrusted domain), never that the account is missing
  redirectWith("/forgot-password", error ? failureCode(error, "unavailable") : "reset-sent")
}

export async function updatePassword(formData: FormData) {
  const token = resetTokenSchema.safeParse(formData.get("token"))
  if (!token.success) return redirectWith("/forgot-password", "link-invalid")

  // The link still works after these, so return to the form with it
  const retry = (message: AuthMessageCode) =>
    redirect(`/reset-password?token=${encodeURIComponent(token.data)}&message=${message}`)
  const password = passwordSchema.safeParse(formData.get("password"))
  if (!password.success) return retry("password-rules")
  if (password.data !== formData.get("confirmPassword")) return retry("passwords-differ")

  const { error } = await callAuth(auth => auth.resetPassword({ newPassword: password.data, token: token.data }))
  if (error?.code === "weak_password") return retry("password-rules")
  if (error) {
    const code = failureCode(error, "link-invalid")
    return code === "link-invalid" ? redirectWith("/forgot-password", code) : retry(code)
  }
  redirectWith("/login", "password-updated")
}

// Returns instead of redirecting, so the caller can load a new document. That drops every private entry
// held in this tab's memory, which a client-side redirect could leave for the Back button.
export async function signOut(): Promise<{ success: true; error?: undefined } | { error: string }> {
  const { error } = await callAuth(auth => auth.signOut())
  // A session that already expired or was revoked is refused with 401. That alone is not proof, so ask again:
  // an outage or a session that still works stays a failure.
  if (error?.status === 401 && (await getCloudSession()).status === "signed-out") {
    await clearAuthCookies()
    return { success: true }
  }
  if (error) return { error: "Your session may still be active. Please try again." }
  return { success: true }
}
