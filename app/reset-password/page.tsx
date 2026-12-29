import { isGuestMode } from "@/lib/auth-mode-server"
import { redirect } from "next/navigation"
import { Sky } from "@/components/shell/sky"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { updatePassword } from "@/app/actions/auth"

export default async function ResetPassword({
  searchParams,
}: {
  searchParams: Promise<{ message: string }>
}) {
  if (isGuestMode()) redirect("/")
  const { message } = await searchParams

  return (
    <main className="relative grid min-h-dvh place-items-center px-5 py-12">
      <Sky className="h-full" />
      <div className="panel relative w-full max-w-sm p-6 sm:p-8">
      <p className="text-sm font-medium">MindOS</p>
      <h1 className="mt-6 text-[28px]">Reset your password</h1>
      <p className="mt-2 text-pretty text-sm text-muted-foreground">
        Enter your new password below.
      </p>

      {message && (
        <p role="alert" className="mt-6 text-sm text-destructive dark:text-[color-mix(in_srgb,var(--destructive)_70%,white)]">
          {message}
        </p>
      )}

      <form action={updatePassword} className="mt-8 grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            type="password"
            name="password"
            autoComplete="new-password"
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
