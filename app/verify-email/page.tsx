import { Sky } from "@/components/shell/sky"

import Link from "next/link"
import { AuthMessage } from "@/components/auth/auth-message"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { resendVerification, verifyEmail } from "@/app/actions/auth"

export default async function VerifyEmail({
  searchParams,
}: {
  searchParams: Promise<{ message?: string | string[] }>
}) {
  const { message } = await searchParams

  return (
    <main className="relative grid min-h-dvh place-items-center px-5 py-12">
      <Sky className="h-full" />
      <div className="panel relative w-full max-w-sm p-6 sm:p-8">
      <p className="text-sm font-medium">MindOS</p>
      <h1 className="mt-6 text-[28px]">Verify your email</h1>
      <p className="mt-2 text-pretty text-sm text-muted-foreground">
        Enter the code we emailed you. If you received a link instead, open it to finish.
      </p>

      <AuthMessage code={message} />

      <form action={verifyEmail} className="mt-8 grid gap-5">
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
          <Label htmlFor="code">Verification code</Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{4,10}"
            title="The numbers from your email"
            required
            className="h-11"
          />
        </div>
        <Button type="submit" size="lg" className="w-full">
          Verify email
        </Button>
        {/* Needs only the email, so it skips the empty code field's check */}
        <Button type="submit" size="lg" variant="outline" className="w-full" formAction={resendVerification} formNoValidate>
          Send a new code
        </Button>
      </form>

      <p className="mt-8 text-sm text-muted-foreground">
        Already verified?{" "}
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
