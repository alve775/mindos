
import Link from "next/link"
import { createClient } from "@/utils/supabase/server"
import { SettingsView } from "@/components/settings/settings-view"

export default async function SettingsPage() {
    const authDisabled =
      process.env.AUTH_DISABLED === "true" ||
      process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user && !authDisabled) {
      return (
        <p className="text-muted-foreground">
          Please <Link href="/login" className="text-primary underline underline-offset-4">log in</Link> to change your settings.
        </p>
      )
    }

    const profile = user
      ? (await supabase.from("users").select("full_name").eq("id", user.id).maybeSingle()).data
      : null

    return (
      <SettingsView
        user={user ? { email: user.email, fullName: profile?.full_name ?? null } : { email: "guest" }}
        guestMode={!user}
      />
    )
}
