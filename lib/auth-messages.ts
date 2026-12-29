// Auth pages receive a short code in the address and look the text up here. Text from the address or
// from the auth server is never shown, so a crafted link can't put words on a MindOS page.
const MESSAGES = {
  "login-required": { tone: "notice", text: "Log in to open your account journal." },
  "session-ended": { tone: "notice", text: "Your session has ended. Log in again to open your account journal." },
  "signed-out": { tone: "notice", text: "You are logged out." },
  "check-email": { tone: "notice", text: "Check your email for a verification code or link." },
  "code-sent": { tone: "notice", text: "If that account still needs verifying, a new code is on its way." },
  "email-verified": { tone: "notice", text: "Your email is verified. You can log in now." },
  "reset-sent": { tone: "notice", text: "If an account uses that email, a reset link is on its way. It works for one hour." },
  "password-updated": { tone: "notice", text: "Your password has been changed. Log in with the new one." },
  "invalid-credentials": { tone: "error", text: "That email and password don't match an account." },
  "email-not-verified": { tone: "error", text: "Verify your email before logging in. Enter your code, or ask for a new one." },
  "signup-failed": { tone: "error", text: "We couldn't create that account. If you already have one, log in or reset your password." },
  "invalid-email": { tone: "error", text: "Enter a valid email address." },
  "password-rules": { tone: "error", text: "Use a password of 8 to 128 characters." },
  "passwords-differ": { tone: "error", text: "The passwords don't match." },
  "invalid-code": { tone: "error", text: "That code is wrong or has expired. Check it, or ask for a new one." },
  "link-invalid": { tone: "error", text: "That link is invalid or has expired. Please ask for a new one." },
  "rate-limited": { tone: "error", text: "Too many attempts. Wait a few minutes, then try again." },
  unavailable: { tone: "error", text: "Accounts can't be reached right now. Please try again shortly." },
} as const satisfies Record<string, { tone: "notice" | "error"; text: string }>

export type AuthMessageCode = keyof typeof MESSAGES

export function authMessage(code: string | string[] | undefined) {
  return typeof code === "string" && Object.hasOwn(MESSAGES, code) ? MESSAGES[code as AuthMessageCode] : null
}
