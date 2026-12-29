import { createNeonAuth, type NeonAuth } from "@neon/auth/next/server"
import { createAuthServer, extractNeonAuthCookies, NEON_AUTH_COOKIE_PREFIX, NEON_AUTH_SESSION_COOKIE_NAME, type RequestContext } from "@neon/auth/server"
import { cookies, headers } from "next/headers"
import { z } from "zod"
import { appOrigin, requireEnv } from "@/lib/neon/env"

function authConfig() {
  return {
    baseUrl: requireEnv("NEON_AUTH_BASE_URL").replace(/\/+$/, ""),
    cookieSecret: requireEnv("NEON_AUTH_COOKIE_SECRET"),
  }
}

let auth: NeonAuth | undefined

/** For Server Actions and route handlers, which can set cookies. Throws when Neon Auth isn't configured. */
export function getAuth(): NeonAuth {
  if (!auth) {
    const { baseUrl, cookieSecret } = authConfig()
    auth = createNeonAuth({ baseUrl, cookies: { secret: cookieSecret } })
  }
  return auth
}

export type CloudSession =
  | { status: "signed-in"; user: { id: string; email: string } }
  | { status: "signed-out" }
  | { status: "unavailable" }

const sessionUserSchema = z.object({ id: z.guid(), email: z.string() })

/**
 * Asks Neon Auth who is signed in, every time. The SDK's signed cookie would keep accepting a revoked
 * session for minutes, so it is never used to decide access.
 *
 * Pass `refresh` only from a Server Action: extending a session needs a new cookie, and a page can't set one.
 */
export async function getCloudSession({ refresh = false } = {}): Promise<CloudSession> {
  const cookieStore = await cookies()
  if (!cookieStore.has(NEON_AUTH_SESSION_COOKIE_NAME)) return { status: "signed-out" }
  const headerStore = await headers()
  const newCookies: Parameters<RequestContext["setCookie"]>[] = []

  try {
    const reader = createAuthServer({
      ...authConfig(),
      context: () => ({
        getCookies: () => extractNeonAuthCookies(headerStore),
        setCookie: (...cookie) => { newCookies.push(cookie) },
        getHeader: name => headerStore.get(name),
        getOrigin: appOrigin,
        getFramework: () => "nextjs",
      }),
    })
    const { data, error } = await reader.getSession({
      query: { disableCookieCache: "true", ...(refresh ? {} : { disableRefresh: "true" }) },
    })
    // An ended session is normally an empty answer, not an error. The SDK also turns the server's own failure to
    // look a session up (FAILED_TO_GET_SESSION, a 500) into a 401 with this code, which proves nothing.
    if (error) {
      return { status: error.status === 401 && error.code !== "session_not_found" ? "signed-out" : "unavailable" }
    }
    if (!data?.session || !data.user) return { status: "signed-out" }
    const user = sessionUserSchema.parse(data.user)
    // Only a live session's cookies are saved. Clearing an ended session's cookie from an action would make
    // Next.js reload the page and send it to login, losing the draft. The stale cookie grants nothing.
    if (refresh) newCookies.forEach(cookie => cookieStore.set(...cookie))
    return { status: "signed-in", user }
  } catch (error) {
    console.error("[neon-auth] Session check failed:", error instanceof Error ? error.name : "unknown")
    return { status: "unavailable" }
  }
}

/** For Server Actions, once a session is known to have ended. The SDK clears cookies itself after a normal log out. */
export async function clearAuthCookies() {
  const cookieStore = await cookies()
  for (const { name } of cookieStore.getAll()) {
    if (!name.startsWith(NEON_AUTH_COOKIE_PREFIX)) continue
    // Not cookieStore.delete(): it leaves out Secure, and browsers ignore that for __Secure- names
    cookieStore.set(name, "", { path: "/", httpOnly: true, secure: true, sameSite: "lax", maxAge: 0 })
  }
}
