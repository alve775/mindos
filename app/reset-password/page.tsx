import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Sky } from "@/components/shell/sky"

import { AuthMessage } from "@/components/auth/auth-message"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { updatePassword } from "@/app/actions/auth"
import { resetTokenSchema } from "@/lib/validations"

// The address holds a one-time token, so never send it to another site
export const metadata: Metadata = { referrer: "same-origin" }

export default async function ResetPassword({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; error?: string | string[]; message?: string | string[] }>
}) {
  // The emailed link goes to Neon Auth, which checks it and returns here with a token or an error
  const { token, error, message } = await searchParams
  const parsedToken = resetTokenSchema.safeParse(token)
  if (error || !parsedToken.success) redirect("/forgot-password?message=link-invalid")

  return (
    <main className="relative grid min-h-dvh place-items-center px-5 py-12">
      <Sky className="h-full" />
      <div className="panel relative w-full max-w-sm p-6 sm:p-8">
      <p className="text-sm font-medium">MindOS</p>
      <h1 className="mt-6 text-[28px]">Reset your password</h1>
      <p className="mt-2 text-pretty text-sm text-muted-foreground">
        Choose a new password of at least 8 characters.
      </p>

      <AuthMessage code={message} />

      <form action={updatePassword} className="mt-8 grid gap-5">
        <input type="hidden" name="token" value={parsedToken.data} />
        <div className="grid gap-2">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            type="password"
            name="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
            className="h-11"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="confirmPassword">Confirm new password</Label>
          <Input
            id="confirmPassword"
            type="password"
            name="confirmPassword"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
            className="h-11"
          />
        </div>
        <Button type="submit" size="lg" className="w-full">
          Update password
        </Button>
      </form>
      </div>
    </main>
  )
}
