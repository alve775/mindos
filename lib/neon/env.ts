// Read when a cloud route runs, never at import: the browser-only app must build and work without these.
export function requireEnv(name: "NEON_AUTH_BASE_URL" | "NEON_AUTH_COOKIE_SECRET" | "DATABASE_URL" | "APP_URL"): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

const RUNTIME_ROLE = "mindos_app"

/**
 * The connection string, only if it logs in as the restricted role. Neon's owner role bypasses row-level
 * security, and its URL is the one the console offers first. The error never includes the URL.
 */
export function runtimeDatabaseUrl(): string {
  const value = requireEnv("DATABASE_URL")
  const url = URL.canParse(value) ? new URL(value) : null
  // Postgres clients can also take the role from a `user` parameter, so that is refused as well
  if (!url || !/^postgres(ql)?:$/.test(url.protocol) || url.username !== RUNTIME_ROLE || url.searchParams.has("user")) {
    throw Object.assign(new Error(`DATABASE_URL must connect as ${RUNTIME_ROLE}`), { code: "DATABASE_URL_ROLE" })
  }
  return value
}

/** The app's own address for links in emails. Request headers are never trusted for this. */
export function appOrigin(): string {
  const url = new URL(requireEnv("APP_URL"))
  const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1"
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal)) {
    throw new Error("APP_URL must use https")
  }
  return url.origin
}
