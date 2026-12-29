// Validate OAuth/email callback redirect destinations so only same-origin URLs are allowed.
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

export function safeCallbackRedirect(redirectTo: string | null | undefined, origin: string): string {
  const fallback = new URL("/", origin).toString()
  if (!redirectTo) return fallback
  if (!redirectTo.startsWith("/") || redirectTo.startsWith("//")) return fallback
  if (redirectTo.includes("\\") || CONTROL_CHARS.test(redirectTo)) return fallback

  try {
    const base = new URL(origin)
    const resolved = new URL(redirectTo, base)
    if (resolved.origin !== base.origin) return fallback
    return resolved.toString()
  } catch {
    return fallback
  }
}
