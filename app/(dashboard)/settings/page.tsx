import { isGuestMode } from "@/lib/auth-mode-server"
import { createClient } from "@/utils/supabase/server"
import { redirect } from "next/navigation"
import { SettingsView } from "@/components/settings/settings-view"

export const metadata = {
  title: "Settings — MindOS",
  description: "Manage your profile, export your data, or delete your account.",
}

export default async function SettingsPage() {
  if (isGuestMode()) {
    return <SettingsView user={{ email: "guest" }} guestMode />
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect("/login")

  const profile = (
    await supabase.from("users").select("full_name").eq("id", user.id).maybeSingle()
  ).data

  return (
    <SettingsView
      user={{ email: user.email, fullName: profile?.full_name ?? null }}
      guestMode={false}
    />
  )
}
