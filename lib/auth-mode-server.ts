/** Resolve guest mode on the server; pass this boolean to client components. */
export function isGuestMode() {
  return process.env.AUTH_DISABLED === "true" || process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
}
