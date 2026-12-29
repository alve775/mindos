import { Sky } from "@/components/shell/sky"
import Link from "next/link"
import { redirect } from "next/navigation"

import { signIn } from "@/app/actions/auth"
import { AuthMessage } from "@/components/auth/auth-message"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getCloudSession } from "@/lib/neon/auth"

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ message?: string | string[]; error?: string | string[] }>
}) {
  if ((await getCloudSession()).status === "signed-in") redirect("/app/journal")
  const { message, error } = await searchParams
  // A failed verification link comes back from Neon with its own `error`
  if (error) redirect("/verify-email?message=link-invalid")

  return (
    <main className="relative grid min-h-dvh place-items-center px-5 py-12">
      <Sky className="h-full" />
      <div className="panel relative w-full max-w-sm p-6 sm:p-8">
      <p className="text-sm font-medium">MindOS</p>
      <h1 className="mt-6 text-[28px]">Log in</h1>
      <p className="mt-2 text-pretty text-sm text-muted-foreground">
        Your account journal is separate from anything saved in this browser.
      </p>

      <AuthMessage code={message} />

      <form action={signIn} className="mt-8 grid gap-5">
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
        <div className="grid gap-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            name="password"
            autoComplete="current-password"
            required
            className="h-11"
          />
          <Link
            href="/forgot-password"
            className="-my-1 -mr-1 ml-auto inline-block rounded-sm px-1 py-1 text-sm text-foreground underline underline-offset-4 decoration-[var(--text-3)] hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full">
          Log in
        </Button>
      </form>

      <p className="mt-8 text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link
          href="/signup"
          className="rounded-sm text-foreground underline underline-offset-4 decoration-[var(--text-3)] hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Sign up
        </Link>
      </p>
      <p className="mt-3 text-sm text-muted-foreground">
        <Link
          href="/"
          className="rounded-sm text-foreground underline underline-offset-4 decoration-[var(--text-3)] hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Use MindOS without an account
        </Link>
      </p>
      </div>
    </main>
  )
}
