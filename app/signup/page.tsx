import { Sky } from "@/components/shell/sky"
import Link from "next/link"
import { redirect } from "next/navigation"

import { signUp } from "@/app/actions/auth"
import { AuthMessage } from "@/components/auth/auth-message"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getCloudSession } from "@/lib/neon/auth"

export default async function Signup({
  searchParams,
}: {
  searchParams: Promise<{ message?: string | string[] }>
}) {
  if ((await getCloudSession()).status === "signed-in") redirect("/app/journal")
  const { message } = await searchParams

  return (
    <main className="relative grid min-h-dvh place-items-center px-5 py-12">
      <Sky className="h-full" />
      <div className="panel relative w-full max-w-sm p-6 sm:p-8">
      <p className="text-sm font-medium">MindOS</p>
      <h1 className="mt-6 text-[28px]">Create an account</h1>
      <p className="mt-2 text-pretty text-sm text-muted-foreground">
        An account keeps a separate journal online. Nothing saved in this browser is copied to it.
      </p>

      <AuthMessage code={message} />

      <form action={signUp} className="mt-8 grid gap-5">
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
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            aria-describedby="password-rules"
            required
            className="h-11"
          />
          <p id="password-rules" className="text-sm text-muted-foreground">At least 8 characters.</p>
        </div>
        <Button type="submit" size="lg" className="w-full">
          Create an account
        </Button>
      </form>

      <p className="mt-8 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href="/login"
          className="rounded-sm text-foreground underline underline-offset-4 decoration-[var(--text-3)] hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Sign in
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
