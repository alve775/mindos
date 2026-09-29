
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { updatePassword } from "@/app/actions/auth"

export default async function ResetPassword({
  searchParams,
}: {
  searchParams: Promise<{ message: string }>
}) {
  const { message } = await searchParams

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-5 py-12">
      <p className="text-xs font-medium uppercase tracking-[0.18em]">MindOS</p>
      <h1 className="mt-10 text-3xl">Reset your password</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Enter your new password below.
      </p>

      {message && (
        <p role="alert" className="mt-6 text-sm text-destructive">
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
    </main>
  )
}
