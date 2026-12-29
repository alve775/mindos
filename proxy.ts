import { NEON_AUTH_SESSION_COOKIE_NAME } from "@neon/auth/server"
import { NextResponse, type NextRequest } from "next/server"

// A quick check that turns away visitors with no session. It proves nothing about who they are: every
// page and action under /app asks Neon Auth itself.
export function proxy(request: NextRequest) {
  // Server Actions pass through, so an expired session gets an answer the open page can show beside its draft
  const isRead = request.method === "GET" || request.method === "HEAD"
  const response = isRead && !request.cookies.has(NEON_AUTH_SESSION_COOKIE_NAME)
    ? NextResponse.redirect(new URL("/login?message=login-required", request.url))
    : NextResponse.next()
  response.headers.set("Cache-Control", "private, no-store")
  return response
}

// Only the account area. Browser-only pages never run this, even for someone with a session.
export const config = { matcher: ["/app", "/app/:path*"] }
