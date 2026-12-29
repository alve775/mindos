"use strict"

// Test-only Node preload for Phase 2 QA regression runs.
// Redirects synthetic Neon Auth and Neon SQL HTTP endpoints to the local QA mock server.
// Loaded only via NODE_OPTIONS=--require when the QA harness starts `next start`.

const mockOrigin = process.env.PHASE2_QA_MOCK_ORIGIN
if (!mockOrigin) {
  throw new Error("PHASE2_QA_MOCK_ORIGIN must be set when using neon-http-preload.cjs")
}

const HOST_PREFIX = new Map([
  ["qa-neon-auth.local", "/neon-auth"],
  ["qa-neon-db.local", "/neon-db"],
  ["api.qa-neon-db.local", "/neon-db"],
  ["apiauth.qa-neon-db.local", "/neon-db"],
])

const originalFetch = globalThis.fetch.bind(globalThis)

function rewriteTarget(input) {
  const rawUrl = typeof input === "string"
    ? input
    : input instanceof URL
      ? input.toString()
      : input && typeof input === "object" && typeof input.url === "string"
        ? input.url
        : null

  if (!rawUrl) return null

  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    return null
  }

  const prefix = HOST_PREFIX.get(parsed.hostname)
  if (!prefix) return null

  return `${mockOrigin}${prefix}${parsed.pathname}${parsed.search}`
}

globalThis.fetch = async function phase2QaFetch(input, init) {
  const rewritten = rewriteTarget(input)
  if (!rewritten) return originalFetch(input, init)

  if (typeof input === "string" || input instanceof URL) {
    return originalFetch(rewritten, init)
  }

  // Request object: preserve method, headers, body, and signal while swapping URL
  const req = input
  const headers = new Headers(req.headers)
  if (init && init.headers) {
    const override = new Headers(init.headers)
    for (const [k, v] of override.entries()) headers.set(k, v)
  }
  const method = (init && init.method) || req.method || "GET"
  let body = init && "body" in init ? init.body : undefined
  if (body === undefined && method !== "GET" && method !== "HEAD" && req.body) {
    body = Buffer.from(await req.clone().arrayBuffer())
  }
  return originalFetch(rewritten, {
    ...init,
    method,
    headers,
    body,
    signal: (init && init.signal) || req.signal,
  })
}
