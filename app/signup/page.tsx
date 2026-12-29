import { isGuestMode } from "@/lib/auth-mode-server"
import { Sky } from "@/components/shell/sky"
import Link from "next/link"
import { headers } from "next/headers"
import { createClient } from "@/utils/supabase/server"
import { redirect } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export default async function Signup({
  searchParams,
}: {
  searchParams: Promise<{ message: string }>
}) {
  if (isGuestMode()) redirect("/")
  const { message } = await searchParams

  const signUp = async (formData: FormData) => {
    "use server"
    if (isGuestMode()) redirect("/")

    const origin = (await headers()).get("origin")
    const email = formData.get("email") as string
    const password = formData.get("password") as string
    const supabase = await createClient()

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/auth/callback`,
      },
    })

    if (error) {
      console.error("Signup Error:", error.message)
      return redirect(`/signup?message=Error: ${encodeURIComponent(error.message)}`)
    }

    return redirect("/login?message=Check email to continue sign in process")
  }

  return (
    <main className="relative grid min-h-dvh place-items-center px-5 py-12">
      <Sky className="h-full" />
      <div className="panel relative w-full max-w-sm p-6 sm:p-8">
      <p className="text-sm font-medium">MindOS</p>
      <h1 className="mt-6 text-[28px]">Create an account</h1>
      <p className="mt-2 text-pretty text-sm text-muted-foreground">
        Enter your email and choose a password to get started.
      </p>

      {message && (
        <p role="alert" className="mt-6 text-sm text-destructive dark:text-[color-mix(in_srgb,var(--destructive)_70%,white)]">
          {message}
        </p>
      )}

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
            required
            className="h-11"
          />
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
      </div>
    </main>
  )
}
