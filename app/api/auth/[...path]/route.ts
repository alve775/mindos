import { getAuth } from "@/lib/neon/auth"
import { appOrigin } from "@/lib/neon/env"

type Context = { params: Promise<{ path: string[] }> }

// Forms use Server Actions, so the browser needs this proxy only to open links from emails. The rest of
// the auth API (organizations, admin, cached sessions) stays closed.
const EMAIL_LINKS = /^(?:verify-email|reset-password\/[\w-]+)$/

export async function GET(request: Request, context: Context) {
  const { path } = await context.params
  if (!EMAIL_LINKS.test(path.join("/"))) return new Response(null, { status: 404 })

  try {
    const response = await getAuth().handler().GET(request, context)
    if (response.status < 400) {
      const location = response.headers.get("location")
      if (location && new URL(location, appOrigin()).origin === appOrigin()) return response
    }
  } catch (error) {
    console.error("[neon-auth] Email link failed:", error instanceof Error ? error.name : "unknown")
  }
  // Send people to the page that can give them a new link
  const page = path[0] === "verify-email" ? "/verify-email" : "/forgot-password"
  return new Response(null, { status: 303, headers: { Location: `${page}?message=link-invalid` } })
}
