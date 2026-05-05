import Link from "next/link"
import { createClient } from "@/utils/supabase/server"
import { redirect } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,  
} from "@/components/ui/card"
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

  return (
    <div className="flex h-screen w-full items-center justify-center px-4">
      <Card className="mx-auto max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl">Login</CardTitle>
          <CardDescription>
            Enter your email below to login to your account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={signIn} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                name="email"
                placeholder="m@example.com"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" name="password" required />
            </div>
            <Link href="/forgot-password" className="ml-auto text-sm underline">
              Forgot your password?
            </Link>
            <Button type="submit" className="w-full">
              Login
            </Button>
            {message && (
              <p className="text-center text-sm text-red-500">
                {message}
              </p>
            )}
          </form>
          <div className="mt-4 text-center text-sm">
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="underline">
              Sign up
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
