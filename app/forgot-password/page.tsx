import { isGuestMode } from "@/lib/auth-mode-server"
import { redirect } from "next/navigation"
import { Sky } from "@/components/shell/sky"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { resetPasswordForEmail } from "@/app/actions/auth"

export default async function ForgotPassword({
  searchParams,
}: {
  searchParams: Promise<{ message: string }>
}) {
  if (isGuestMode()) redirect("/")
  const { message } = await searchParams

  // "Check your email for the reset link" is the success message; anything else is a failure.
  const isNotice = !!message && /^check /i.test(message)

  return (
    <main className="relative grid min-h-dvh place-items-center px-5 py-12">
      <Sky className="h-full" />
      <div className="panel relative w-full max-w-sm p-6 sm:p-8">
      <p className="text-sm font-medium">MindOS</p>
      <h1 className="mt-6 text-[28px]">Forgot your password?</h1>
      <p className="mt-2 text-pretty text-sm text-muted-foreground">
        Enter your email and we will send you a link to reset it.
      </p>

      {message &&
        (isNotice ? (
          <p role="status" className="mt-6 text-sm text-foreground">
            {message}
          </p>
        ) : (
          <p role="alert" className="mt-6 text-sm text-destructive dark:text-[color-mix(in_srgb,var(--destructive)_70%,white)]">
            {message}
          </p>
        ))}

      <form action={resetPasswordForEmail} className="mt-8 grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            className="h-11 placeholder:text-foreground/80"
          />
        </div>
        <Button type="submit" size="lg" className="w-full">
          Send reset link
        </Button>
      </form>

      <p className="mt-8 text-sm text-muted-foreground">
        Remember your password?{" "}
        <Link
          href="/login"
          className="rounded-sm text-foreground underline underline-offset-4 decoration-[var(--text-3)] hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Log in
        </Link>
      </p>
      </div>
    </main>
  )
}
