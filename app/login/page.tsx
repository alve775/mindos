import Link from "next/link"
import { createClient } from "@/utils/supabase/server"
import { redirect } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ message: string }>
}) {
  const authDisabled =
    process.env.AUTH_DISABLED === "true" ||
    process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  if (authDisabled) {
    redirect("/")
  }
  const { message } = await searchParams

  const signIn = async (formData: FormData) => {
    "use server"

    const email = formData.get("email") as string
    const password = formData.get("password") as string
    try {
      const supabase = await createClient()
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })
        
      if (error) {
        return redirect("/login?message=Could not authenticate user")
      }

      return redirect("/")
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'NEXT_REDIRECT') {
        throw err;
      }
      console.error("Login Error:", err)
      const errMessage = err instanceof Error ? err.message : String(err)
      return redirect(
        `/login?message=Supabase connection failed. Details: ${encodeURIComponent(errMessage)}`
      )
    }
  }

  // "Check email to continue sign in process" arrives here after signing up; it is
  // a notice, not a failure, so it is read out politely and not styled as an error.
  const isNotice = !!message && /^check /i.test(message)

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-5 py-12">
      <p className="text-xs font-medium uppercase tracking-[0.18em]">MindOS</p>
      <h1 className="mt-10 text-3xl">Log in</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Enter your email and password to continue.
      </p>

      {message &&
        (isNotice ? (
          <p role="status" className="mt-6 text-sm text-foreground">
            {message}
          </p>
        ) : (
          <p role="alert" className="mt-6 text-sm text-destructive">
            {message}
          </p>
        ))}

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
            className="h-11"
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
            className="-my-1 -mr-1 ml-auto inline-block rounded-sm px-1 py-1 text-sm text-primary underline underline-offset-4 decoration-primary/40 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
          className="rounded-sm text-primary underline underline-offset-4 decoration-primary/40 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Sign up
        </Link>
      </p>
    </main>
  )
}
