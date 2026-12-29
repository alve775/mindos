import { isGuestMode } from "@/lib/auth-mode-server"
import { safeCallbackRedirect } from "@/lib/auth-redirect"
import { createClient } from "@/utils/supabase/server"
import { NextResponse } from "next/server"

export async function GET(request: Request) {
  if (isGuestMode()) {
    return NextResponse.redirect(new URL("/", request.url))
  }

  // The `/auth/callback` route exchanges an auth code for the user's session.
  // https://supabase.com/docs/guides/auth/server-side/nextjs
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get("code")
  const origin = requestUrl.origin
  const redirectTo = requestUrl.searchParams.get("redirect_to")

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      console.error("Auth callback failed:", error.message)
    }
  }

  return NextResponse.redirect(safeCallbackRedirect(redirectTo, origin))
}
